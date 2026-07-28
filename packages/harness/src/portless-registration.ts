import { spawn, type ChildProcess } from "node:child_process"
import { randomUUID } from "node:crypto"
import fs from "node:fs/promises"
import path from "node:path"

import { Effect } from "effect"

import { HarnessPortlessRegistrationError } from "./errors.js"

const DEFAULT_LOCK_TIMEOUT_MS = 15_000
const DEFAULT_ROUTE_TIMEOUT_MS = 15_000
const LOCK_OWNER_WRITE_GRACE_MS = 1_000
const LOCK_RETRY_MS = 20
const SIGNAL_EXIT_CODES: Partial<Record<NodeJS.Signals, number>> = {
  SIGHUP: 129,
  SIGINT: 130,
  SIGQUIT: 131,
  SIGTERM: 143,
}
const SUPPORTED_SIGNALS: readonly NodeJS.Signals[] = ["SIGHUP", "SIGINT", "SIGQUIT", "SIGTERM"]

type RegistrationLockOwner = {
  pid: number
  token: string
}

type PortlessRouteRecord = {
  hostname: string
  pid: number
  port: number
}

export type PortlessServiceLaunchOptions = {
  readonly command: string
  readonly commandArgs: readonly string[]
  readonly cwd: string
  readonly env: NodeJS.ProcessEnv
  readonly hostname: string
  readonly port: number
  readonly serviceName: string
}

export type PortlessRegistrationLockOptions = {
  readonly ownerPid?: number
  readonly stateDir: string
  readonly timeoutMs?: number
}

export const launchPortlessServiceEffect = Effect.fn("harness.portless.launch")(
  (options: PortlessServiceLaunchOptions) =>
    Effect.tryPromise({
      try: () => launchPortlessService(options),
      catch: (cause) =>
        cause instanceof HarnessPortlessRegistrationError
          ? cause
          : new HarnessPortlessRegistrationError({
              cause,
              operation: `Launching Portless service ${options.serviceName}`,
            }),
    })
)

export async function withPortlessRegistrationLock<Value>(
  options: PortlessRegistrationLockOptions,
  task: () => Promise<Value>
): Promise<Value> {
  const release = await acquirePortlessRegistrationLock(options)

  try {
    return await task()
  } finally {
    await release()
  }
}

async function launchPortlessService(options: PortlessServiceLaunchOptions): Promise<number> {
  const stateDir = resolvePortlessStateDir(options.env)
  let child: ChildProcess | undefined
  let childExit: Promise<number> | undefined
  let removeSignalHandlers = () => {}

  try {
    await withPortlessRegistrationLock({ stateDir }, async () => {
      child = spawn(
        "portless",
        [
          options.serviceName,
          "--force",
          "--app-port",
          String(options.port),
          "--",
          options.command,
          ...options.commandArgs,
        ],
        {
          cwd: options.cwd,
          env: options.env,
          shell: process.platform === "win32",
          stdio: "inherit",
        }
      )
      childExit = waitForChildExit(child)
      removeSignalHandlers = forwardSignals(child)

      await waitForPortlessRoute({
        child,
        childExit,
        hostname: options.hostname,
        port: options.port,
        routesPath: path.join(stateDir, "routes.json"),
        timeoutMs: DEFAULT_ROUTE_TIMEOUT_MS,
      })
    })

    if (!child || !childExit) {
      throw new HarnessPortlessRegistrationError({
        operation: `Launching Portless service ${options.serviceName}`,
        cause: new Error("Portless child process was not created."),
      })
    }

    return await childExit
  } catch (cause) {
    child?.kill("SIGTERM")
    throw cause
  } finally {
    removeSignalHandlers()
  }
}

async function acquirePortlessRegistrationLock(
  options: PortlessRegistrationLockOptions
): Promise<() => Promise<void>> {
  const owner: RegistrationLockOwner = {
    pid: options.ownerPid ?? process.pid,
    token: randomUUID(),
  }
  const lockPath = path.join(options.stateDir, "harness-registration.lock")
  const ownerPath = path.join(lockPath, "owner.json")
  const timeoutMs = options.timeoutMs ?? DEFAULT_LOCK_TIMEOUT_MS
  const deadline = Date.now() + timeoutMs

  await fs.mkdir(options.stateDir, { mode: 0o700, recursive: true })

  while (Date.now() < deadline) {
    try {
      await fs.mkdir(lockPath, { mode: 0o700 })
      await fs.writeFile(ownerPath, `${JSON.stringify(owner)}\n`, { mode: 0o600 })

      return async () => {
        const currentOwner = await readLockOwner(ownerPath)

        if (currentOwner?.token === owner.token) {
          await fs.rm(lockPath, { force: true, recursive: true })
        }
      }
    } catch (cause) {
      if (readErrorCode(cause) !== "EEXIST") {
        throw new HarnessPortlessRegistrationError({
          cause,
          operation: `Acquiring Portless registration lock at ${lockPath}`,
        })
      }

      const existingOwner = await readLockOwner(ownerPath)

      if (existingOwner && !processExists(existingOwner.pid)) {
        await removeAbandonedLock(lockPath, ownerPath, existingOwner.token)
        continue
      }

      if (!existingOwner && (await isOlderThan(lockPath, LOCK_OWNER_WRITE_GRACE_MS))) {
        await fs.rm(lockPath, { force: true, recursive: true })
        continue
      }

      await delay(LOCK_RETRY_MS)
    }
  }

  throw new HarnessPortlessRegistrationError({
    cause: new Error(`Timed out after ${timeoutMs}ms.`),
    operation: `Acquiring Portless registration lock at ${lockPath}`,
  })
}

async function removeAbandonedLock(
  lockPath: string,
  ownerPath: string,
  expectedToken: string
): Promise<void> {
  const currentOwner = await readLockOwner(ownerPath)

  if (currentOwner?.token === expectedToken && !processExists(currentOwner.pid)) {
    await fs.rm(lockPath, { force: true, recursive: true })
  }
}

async function readLockOwner(ownerPath: string): Promise<RegistrationLockOwner | null> {
  try {
    const parsed: unknown = JSON.parse(await fs.readFile(ownerPath, "utf8"))

    if (
      isUnknownRecord(parsed) &&
      typeof parsed.pid === "number" &&
      typeof parsed.token === "string"
    ) {
      return { pid: parsed.pid, token: parsed.token }
    }
  } catch (cause) {
    if (readErrorCode(cause) !== "ENOENT" && !(cause instanceof SyntaxError)) {
      throw cause
    }
  }

  return null
}

async function waitForPortlessRoute(options: {
  child: ChildProcess
  childExit: Promise<number>
  hostname: string
  port: number
  routesPath: string
  timeoutMs: number
}): Promise<void> {
  const deadline = Date.now() + options.timeoutMs

  while (Date.now() < deadline) {
    if (options.child.pid === undefined || options.child.pid === 0) {
      throw new HarnessPortlessRegistrationError({
        cause: new Error("Portless child process has no PID."),
        operation: `Registering Portless route ${options.hostname}`,
      })
    }

    const routes = await readPortlessRoutes(options.routesPath)
    const registered = routes.some(
      (route) =>
        route.hostname === options.hostname &&
        route.pid === options.child.pid &&
        route.port === options.port
    )

    if (registered) {
      return
    }

    const outcome = await Promise.race([
      options.childExit.then((exitCode) => ({ exitCode, type: "exit" as const })),
      delay(LOCK_RETRY_MS).then(() => ({ type: "retry" as const })),
    ])

    if (outcome.type === "exit") {
      throw new HarnessPortlessRegistrationError({
        cause: new Error(`Portless exited with code ${outcome.exitCode} before registration.`),
        operation: `Registering Portless route ${options.hostname}`,
      })
    }
  }

  options.child.kill("SIGTERM")

  throw new HarnessPortlessRegistrationError({
    cause: new Error(`Timed out after ${options.timeoutMs}ms.`),
    operation: `Registering Portless route ${options.hostname}`,
  })
}

async function readPortlessRoutes(routesPath: string): Promise<PortlessRouteRecord[]> {
  try {
    const parsed: unknown = JSON.parse(await fs.readFile(routesPath, "utf8"))

    if (!Array.isArray(parsed)) {
      return []
    }

    return parsed.filter(
      (route): route is PortlessRouteRecord =>
        isUnknownRecord(route) &&
        typeof route.hostname === "string" &&
        typeof route.pid === "number" &&
        typeof route.port === "number"
    )
  } catch (cause) {
    if (readErrorCode(cause) !== "ENOENT" && !(cause instanceof SyntaxError)) {
      throw cause
    }

    return []
  }
}

function waitForChildExit(child: ChildProcess): Promise<number> {
  return new Promise((resolve, reject) => {
    child.once("error", reject)
    child.once("exit", (code, signal) => {
      resolve(signal ? (SIGNAL_EXIT_CODES[signal] ?? 1) : (code ?? 1))
    })
  })
}

function forwardSignals(child: ChildProcess): () => void {
  const handlers = new Map(
    SUPPORTED_SIGNALS.map((signal) => [
      signal,
      () => {
        child.kill(signal)
      },
    ])
  )

  for (const [signal, handler] of handlers) {
    process.on(signal, handler)
  }

  return () => {
    for (const [signal, handler] of handlers) {
      process.off(signal, handler)
    }
  }
}

async function isOlderThan(filePath: string, milliseconds: number): Promise<boolean> {
  try {
    const stat = await fs.stat(filePath)
    return Date.now() - stat.mtimeMs > milliseconds
  } catch (cause) {
    if (readErrorCode(cause) === "ENOENT") {
      return false
    }

    throw cause
  }
}

function resolvePortlessStateDir(env: NodeJS.ProcessEnv): string {
  const stateDir = env.PORTLESS_STATE_DIR

  if (stateDir === undefined || stateDir.length === 0) {
    throw new Error("PORTLESS_STATE_DIR is required for isolated Portless registration.")
  }

  return stateDir
}

function processExists(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false
  }

  try {
    process.kill(pid, 0)
    return true
  } catch (cause) {
    return readErrorCode(cause) === "EPERM"
  }
}

function readErrorCode(cause: unknown): string | undefined {
  return cause instanceof Error && "code" in cause ? String(cause.code) : undefined
}

function isUnknownRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds)
  })
}
