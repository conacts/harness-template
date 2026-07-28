import { randomUUID } from "node:crypto"
import fs from "node:fs/promises"
import path from "node:path"

import { Effect } from "effect"

import { HarnessResourceLeaseError } from "./schema.js"

const LOCK_OWNER_WRITE_GRACE_MS = 1_000
const LOCK_RETRY_MS = 20

export type RegistryLock = {
  readonly lockPath: string
  readonly ownerPath: string
  readonly token: string
}

type RegistryLockOwner = {
  readonly pid: number
  readonly token: string
}

type RegistryLockOwnerState =
  | {
      readonly owner: RegistryLockOwner
      readonly status: "present"
    }
  | {
      readonly status: "malformed" | "missing"
    }

type AcquireRegistryLockOptions = {
  /**
   * Internal seam for deterministically exercising the owner-publication race.
   */
  readonly beforeOwnerlessRemoval?: () => Promise<void> | void
  readonly lockPath: string
  readonly timeoutMs: number
}

export function acquireRegistryLockEffect(
  options: AcquireRegistryLockOptions
): Effect.Effect<RegistryLock, HarnessResourceLeaseError> {
  return Effect.tryPromise({
    try: () => acquireRegistryLock(options),
    catch: (cause) =>
      cause instanceof HarnessResourceLeaseError
        ? cause
        : new HarnessResourceLeaseError({
            cause,
            code: "registry-lock-failed",
            filePath: options.lockPath,
            message: `Could not acquire harness resource registry lock: ${options.lockPath}`,
          }),
  })
}

export function releaseRegistryLockEffect(
  lock: RegistryLock
): Effect.Effect<void, HarnessResourceLeaseError> {
  return Effect.tryPromise({
    try: () => releaseRegistryLock(lock),
    catch: (cause) =>
      cause instanceof HarnessResourceLeaseError
        ? cause
        : new HarnessResourceLeaseError({
            cause,
            code: "registry-unlock-failed",
            filePath: lock.lockPath,
            message: `Could not release harness resource registry lock: ${lock.lockPath}`,
          }),
  })
}

async function acquireRegistryLock(options: AcquireRegistryLockOptions): Promise<RegistryLock> {
  const owner: RegistryLockOwner = {
    pid: process.pid,
    token: randomUUID(),
  }
  const ownerPath = path.join(options.lockPath, "owner.json")
  const deadline = Date.now() + options.timeoutMs

  while (Date.now() < deadline) {
    try {
      await fs.mkdir(options.lockPath, { mode: 0o700 })
      await publishRegistryLockOwner(options.lockPath, ownerPath, owner)

      return {
        lockPath: options.lockPath,
        ownerPath,
        token: owner.token,
      }
    } catch (cause) {
      const code = readErrorCode(cause)

      if (code === "ENOENT") {
        continue
      }
      if (code !== "EEXIST") {
        throw cause
      }

      try {
        await assertLockPathIsSafe(options.lockPath)
      } catch (lockCause) {
        if (readErrorCode(lockCause) === "ENOENT") {
          continue
        }

        throw lockCause
      }
      const ownerState = await readRegistryLockOwner(ownerPath)

      if (ownerState.status === "present" && !processExists(ownerState.owner.pid)) {
        await removeAbandonedRegistryLock(options.lockPath, ownerPath, ownerState.owner.token)
        continue
      }

      if (ownerState.status !== "present") {
        const isOlder = await pathIsOlderThan(options.lockPath, LOCK_OWNER_WRITE_GRACE_MS)

        if (isOlder === null) {
          continue
        }
        if (isOlder) {
          if (ownerState.status === "missing") {
            await options.beforeOwnerlessRemoval?.()

            if (await removeOwnerlessRegistryLock(options.lockPath, ownerPath)) {
              continue
            }
          } else if (await removeMalformedRegistryLock(options.lockPath, ownerPath)) {
            continue
          }
        }
      }

      await delay(LOCK_RETRY_MS)
    }
  }

  throw new HarnessResourceLeaseError({
    code: "registry-lock-timeout",
    filePath: options.lockPath,
    message: `Timed out after ${options.timeoutMs}ms acquiring resource registry lock.`,
  })
}

async function releaseRegistryLock(lock: RegistryLock): Promise<void> {
  const ownerState = await readRegistryLockOwner(lock.ownerPath)

  if (ownerState.status !== "present" || ownerState.owner.token !== lock.token) {
    throw new HarnessResourceLeaseError({
      code: "registry-lock-ownership-lost",
      filePath: lock.lockPath,
      message: "Harness resource registry lock ownership changed before release.",
    })
  }

  await fs.rm(lock.lockPath, { force: true, recursive: true })
}

async function removeAbandonedRegistryLock(
  lockPath: string,
  ownerPath: string,
  expectedToken: string
): Promise<void> {
  const ownerState = await readRegistryLockOwner(ownerPath)

  if (
    ownerState.status === "present" &&
    ownerState.owner.token === expectedToken &&
    !processExists(ownerState.owner.pid)
  ) {
    await fs.rm(lockPath, { force: true, recursive: true })
  }
}

async function removeOwnerlessRegistryLock(lockPath: string, ownerPath: string): Promise<boolean> {
  if ((await readRegistryLockOwner(ownerPath)).status !== "missing") {
    return false
  }

  try {
    await fs.rmdir(lockPath)
    return true
  } catch (cause) {
    const code = readErrorCode(cause)

    if (code === "ENOENT") {
      return true
    }
    if (code === "EEXIST" || code === "ENOTEMPTY") {
      return false
    }

    throw cause
  }
}

async function removeMalformedRegistryLock(lockPath: string, ownerPath: string): Promise<boolean> {
  if ((await readRegistryLockOwner(ownerPath)).status !== "malformed") {
    return false
  }

  try {
    await fs.unlink(ownerPath)
  } catch (cause) {
    if (readErrorCode(cause) === "ENOENT") {
      return false
    }

    throw cause
  }

  return removeOwnerlessRegistryLock(lockPath, ownerPath)
}

async function publishRegistryLockOwner(
  lockPath: string,
  ownerPath: string,
  owner: RegistryLockOwner
): Promise<void> {
  const temporaryPath = `${lockPath}.${owner.token}.owner.tmp`

  try {
    await fs.writeFile(temporaryPath, `${JSON.stringify(owner)}\n`, {
      flag: "wx",
      mode: 0o600,
    })
    await fs.link(temporaryPath, ownerPath)
  } finally {
    await removeFileIfExists(temporaryPath)
  }
}

async function removeFileIfExists(filePath: string): Promise<void> {
  try {
    await fs.unlink(filePath)
  } catch (cause) {
    if (readErrorCode(cause) !== "ENOENT") {
      throw cause
    }
  }
}

async function readRegistryLockOwner(ownerPath: string): Promise<RegistryLockOwnerState> {
  let contents: string

  try {
    contents = await fs.readFile(ownerPath, "utf8")
  } catch (cause) {
    if (readErrorCode(cause) === "ENOENT") {
      return { status: "missing" }
    }

    throw cause
  }

  try {
    const parsed: unknown = JSON.parse(contents)

    if (
      isUnknownRecord(parsed) &&
      Number.isInteger(parsed.pid) &&
      typeof parsed.pid === "number" &&
      parsed.pid > 0 &&
      typeof parsed.token === "string" &&
      parsed.token.length > 0
    ) {
      return {
        owner: {
          pid: parsed.pid,
          token: parsed.token,
        },
        status: "present",
      }
    }
  } catch (cause) {
    if (!(cause instanceof SyntaxError)) {
      throw cause
    }
  }

  return { status: "malformed" }
}

async function assertLockPathIsSafe(lockPath: string): Promise<void> {
  const stats = await fs.lstat(lockPath)

  if (!stats.isDirectory() || stats.isSymbolicLink()) {
    throw new HarnessResourceLeaseError({
      code: "registry-lock-invalid",
      filePath: lockPath,
      message: `Harness resource registry lock is not a private directory: ${lockPath}`,
    })
  }
}

async function pathIsOlderThan(filePath: string, ageMs: number): Promise<boolean | null> {
  try {
    const stats = await fs.stat(filePath)
    return Date.now() - stats.mtimeMs > ageMs
  } catch (cause) {
    if (readErrorCode(cause) === "ENOENT") {
      return null
    }

    throw cause
  }
}

function processExists(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (cause) {
    return readErrorCode(cause) === "EPERM"
  }
}

function delay(durationMs: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, durationMs)
  })
}

function isUnknownRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function readErrorCode(error: unknown): unknown {
  if (!isUnknownRecord(error)) {
    return undefined
  }

  return error.code
}
