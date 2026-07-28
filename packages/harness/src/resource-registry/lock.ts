import { execFile } from "node:child_process"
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
  readonly processInstanceId: string | null
  readonly token: string
}

type RegistryLockOwnerState =
  | {
      readonly owner: RegistryLockOwner
      readonly ownerPath: string
      readonly status: "present"
    }
  | {
      readonly ownerPath: string
      readonly status: "malformed"
    }
  | {
      readonly status: "missing"
    }

type AcquireRegistryLockOptions = {
  /**
   * Internal seam for deterministically exercising dead-owner reclamation races.
   */
  readonly beforeAbandonedOwnerRemoval?: () => Promise<void> | void
  /**
   * Internal seam for deterministically exercising the owner-publication race.
   */
  readonly beforeOwnerlessRemoval?: () => Promise<void> | void
  readonly lockPath: string
  /** Host-shared lock owners must be readable by every local OS account. */
  readonly shared?: boolean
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
  const processInstanceId = await readProcessInstanceId(process.pid)

  if (processInstanceId === null) {
    throw new HarnessResourceLeaseError({
      code: "registry-lock-process-identity-failed",
      filePath: options.lockPath,
      message: "Could not resolve the current process instance for registry lock ownership.",
    })
  }

  const owner: RegistryLockOwner = {
    pid: process.pid,
    processInstanceId,
    token: randomUUID(),
  }
  const ownerPath = registryLockOwnerPath(options.lockPath, owner.token)
  const deadline = Date.now() + options.timeoutMs

  while (Date.now() < deadline) {
    try {
      await fs.mkdir(options.lockPath, { mode: options.shared === true ? 0o777 : 0o700 })
      if (options.shared === true) {
        await fs.chmod(options.lockPath, 0o777)
      }
      await publishRegistryLockOwner(options.lockPath, ownerPath, owner, options.shared === true)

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
        const lockCode = readErrorCode(lockCause)

        if (lockCode === "ENOENT" || (options.shared === true && lockCode === "EACCES")) {
          await delay(LOCK_RETRY_MS)
          continue
        }

        throw lockCause
      }
      let ownerState: RegistryLockOwnerState

      try {
        ownerState = await findRegistryLockOwner(options.lockPath)
      } catch (ownerCause) {
        if (options.shared === true && readErrorCode(ownerCause) === "EACCES") {
          await delay(LOCK_RETRY_MS)
          continue
        }

        throw ownerCause
      }

      if (ownerState.status === "present" && !(await processInstanceExists(ownerState.owner))) {
        await removeAbandonedRegistryLock(
          options.lockPath,
          ownerState.ownerPath,
          ownerState.owner.token,
          options.beforeAbandonedOwnerRemoval
        )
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

            if (await removeOwnerlessRegistryLock(options.lockPath)) {
              continue
            }
          } else if (await removeMalformedRegistryLock(options.lockPath, ownerState.ownerPath)) {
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
  const ownerState = await readRegistryLockOwnerFile(lock.ownerPath)

  if (ownerState.status !== "present" || ownerState.owner.token !== lock.token) {
    throw lockOwnershipLost(lock.lockPath)
  }

  try {
    await fs.unlink(lock.ownerPath)
  } catch (cause) {
    if (readErrorCode(cause) === "ENOENT") {
      throw lockOwnershipLost(lock.lockPath)
    }

    throw cause
  }

  if (!(await removeOwnerlessRegistryLock(lock.lockPath))) {
    throw lockOwnershipLost(lock.lockPath)
  }
}

async function removeAbandonedRegistryLock(
  lockPath: string,
  ownerPath: string,
  expectedToken: string,
  beforeRemoval: (() => Promise<void> | void) | undefined
): Promise<void> {
  const ownerState = await readRegistryLockOwnerFile(ownerPath)

  if (
    ownerState.status === "present" &&
    ownerState.owner.token === expectedToken &&
    !(await processInstanceExists(ownerState.owner))
  ) {
    await beforeRemoval?.()

    try {
      await fs.unlink(ownerPath)
    } catch (cause) {
      if (readErrorCode(cause) === "ENOENT") {
        return
      }

      throw cause
    }

    await removeOwnerlessRegistryLock(lockPath)
  }
}

async function removeOwnerlessRegistryLock(lockPath: string): Promise<boolean> {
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
  if ((await readRegistryLockOwnerFile(ownerPath)).status !== "malformed") {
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

  return removeOwnerlessRegistryLock(lockPath)
}

async function publishRegistryLockOwner(
  lockPath: string,
  ownerPath: string,
  owner: RegistryLockOwner,
  shared: boolean
): Promise<void> {
  const temporaryPath = `${lockPath}.${owner.token}.owner.tmp`

  try {
    await fs.writeFile(temporaryPath, `${JSON.stringify(owner)}\n`, {
      flag: "wx",
      mode: shared ? 0o644 : 0o600,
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

async function findRegistryLockOwner(lockPath: string): Promise<RegistryLockOwnerState> {
  let names: string[]

  try {
    names = await fs.readdir(lockPath)
  } catch (cause) {
    if (readErrorCode(cause) === "ENOENT") {
      return { status: "missing" }
    }

    throw cause
  }

  const ownerNames = names.filter(isRegistryLockOwnerFileName).sort()

  if (ownerNames.length === 0) {
    return { status: "missing" }
  }
  if (ownerNames.length > 1) {
    throw new HarnessResourceLeaseError({
      code: "registry-lock-invalid",
      filePath: lockPath,
      message: `Harness resource registry lock has multiple owner records: ${lockPath}`,
    })
  }

  const ownerName = ownerNames[0]

  if (ownerName === undefined) {
    return { status: "missing" }
  }

  const ownerPath = path.join(lockPath, ownerName)
  const ownerState = await readRegistryLockOwnerFile(ownerPath)

  if (ownerState.status !== "present" || ownerName === "owner.json") {
    return ownerState
  }

  return ownerName === registryLockOwnerFileName(ownerState.owner.token)
    ? ownerState
    : {
        ownerPath,
        status: "malformed",
      }
}

async function readRegistryLockOwnerFile(ownerPath: string): Promise<RegistryLockOwnerState> {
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
      (parsed.processInstanceId === undefined ||
        (typeof parsed.processInstanceId === "string" && parsed.processInstanceId.length > 0)) &&
      typeof parsed.token === "string" &&
      parsed.token.length > 0
    ) {
      return {
        owner: {
          pid: parsed.pid,
          processInstanceId: parsed.processInstanceId ?? null,
          token: parsed.token,
        },
        ownerPath,
        status: "present",
      }
    }
  } catch (cause) {
    if (!(cause instanceof SyntaxError)) {
      throw cause
    }
  }

  return {
    ownerPath,
    status: "malformed",
  }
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

async function processInstanceExists(owner: RegistryLockOwner): Promise<boolean> {
  if (!processExists(owner.pid)) {
    return false
  }
  if (owner.processInstanceId === null) {
    return true
  }

  const currentInstanceId = await readProcessInstanceId(owner.pid)

  return currentInstanceId === null || currentInstanceId === owner.processInstanceId
}

async function readProcessInstanceId(pid: number): Promise<string | null> {
  if (process.platform === "linux") {
    const linuxInstanceId = await readLinuxProcessInstanceId(pid)

    if (linuxInstanceId !== null) {
      return linuxInstanceId
    }
    if (!processExists(pid)) {
      return null
    }
  }

  if (process.platform === "win32") {
    const startedAt = await readCommandOutput("powershell.exe", [
      "-NoLogo",
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      `(Get-Process -Id ${pid} -ErrorAction Stop).StartTime.ToUniversalTime().Ticks`,
    ])

    return startedAt === null ? null : `win32:${startedAt}`
  }

  const startedAt = await readCommandOutput("ps", ["-o", "lstart=", "-p", String(pid)])

  return startedAt === null ? null : `${process.platform}:${startedAt}`
}

async function readLinuxProcessInstanceId(pid: number): Promise<string | null> {
  try {
    const [bootId, processStat] = await Promise.all([
      fs.readFile("/proc/sys/kernel/random/boot_id", "utf8"),
      fs.readFile(`/proc/${pid}/stat`, "utf8"),
    ])
    const commandEnd = processStat.lastIndexOf(")")
    const processFields =
      commandEnd === -1
        ? []
        : processStat
            .slice(commandEnd + 1)
            .trim()
            .split(/\s+/u)
    const startTimeTicks = processFields[19]

    return startTimeTicks === undefined || startTimeTicks.length === 0
      ? null
      : `linux:${bootId.trim()}:${startTimeTicks}`
  } catch {
    return null
  }
}

function readCommandOutput(command: string, args: readonly string[]): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(
      command,
      [...args],
      {
        encoding: "utf8",
        windowsHide: true,
      },
      (error, stdout) => {
        if (error !== null) {
          resolve(null)
          return
        }

        const output = stdout.trim()
        resolve(output.length === 0 ? null : output)
      }
    )
  })
}

function registryLockOwnerPath(lockPath: string, token: string): string {
  return path.join(lockPath, registryLockOwnerFileName(token))
}

function registryLockOwnerFileName(token: string): string {
  return `owner.${token}.json`
}

function isRegistryLockOwnerFileName(fileName: string): boolean {
  return fileName === "owner.json" || (fileName.startsWith("owner.") && fileName.endsWith(".json"))
}

function lockOwnershipLost(lockPath: string): HarnessResourceLeaseError {
  return new HarnessResourceLeaseError({
    code: "registry-lock-ownership-lost",
    filePath: lockPath,
    message: "Harness resource registry lock ownership changed before release.",
  })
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
