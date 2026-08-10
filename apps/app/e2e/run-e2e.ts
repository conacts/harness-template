import { spawn, type ChildProcess } from "node:child_process"
import { setTimeout as delay } from "node:timers/promises"
import { fileURLToPath } from "node:url"

import { env } from "../env"
import { preflightAgentBrowser } from "../test-support/agent-browser-driver"
import { E2eLauncherServiceError, formatE2eRunnerFailure } from "./runner-diagnostics"

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url))
let suppressManagedServiceOutput = false

type ManagedService = {
  readonly command: string[]
  readonly isReady: () => Promise<boolean>
  readonly name: string
  readonly port: string
  readonly serviceName: string
  readonly url: string
}

type CommandResult = {
  readonly code: number | null
  readonly signal: NodeJS.Signals | null
}

async function main(): Promise<void> {
  const services = createManagedServices()
  const managedServices: ChildProcess[] = []
  const requestedTestFiles = process.argv.slice(2)

  try {
    const browserPreflight = await preflightAgentBrowser()
    process.stdout.write(`App E2E browser preflight: ${JSON.stringify(browserPreflight)}\n`)
    const readyState = await Promise.all(services.map((service) => service.isReady()))

    if (readyState.includes(false)) {
      await runRequiredCommand("pnpm", ["portless:proxy:start"])
    }

    for (const workspace of [
      { index: 1, name: "app" },
      { index: 2, name: "web" },
    ]) {
      if (readyState[workspace.index] !== true) {
        process.stdout.write(`Building ${workspace.name} for production-mode app e2e.\n`)
        await runRequiredCommand("pnpm", ["--filter", workspace.name, "build"])
      }
    }

    for (const [index, service] of services.entries()) {
      if (readyState[index] === true) {
        process.stdout.write(`${service.name} app e2e target is ready: ${service.url}\n`)
        continue
      }

      process.stdout.write(
        `${service.name} app e2e target is not ready at ${service.url}; starting the service.\n`
      )
      const child = spawnManagedService(service)
      managedServices.push(child)
      await waitForServiceReady(service, child)
    }

    const result = await runCommand("pnpm", [
      "--filter",
      "app",
      "exec",
      "vitest",
      "run",
      "--config",
      "vitest.e2e.config.ts",
      ...requestedTestFiles,
    ])

    process.exitCode = result.code ?? 1
  } finally {
    for (const child of managedServices.reverse()) {
      await stopManagedService(child)
    }
  }
}

function createManagedServices(): ManagedService[] {
  const apiUrl = readRequiredUrl(env.HARNESS_API_URL, "HARNESS_API_URL")
  const appUrl = readRequiredUrl(env.HARNESS_APP_URL, "HARNESS_APP_URL")
  const webUrl = readRequiredUrl(env.HARNESS_WEB_URL, "HARNESS_WEB_URL")

  return [
    {
      command: ["pnpm", "--filter", "api", "dev:server"],
      isReady: () => isApiReady(apiUrl),
      name: "API",
      port: readRequiredEnv(env.HARNESS_API_PORT, "HARNESS_API_PORT"),
      serviceName: readRequiredEnv(env.HARNESS_API_SERVICE_NAME, "HARNESS_API_SERVICE_NAME"),
      url: apiUrl,
    },
    {
      command: ["pnpm", "--filter", "app", "start:next"],
      isReady: () => isBrowserAppReady(new URL("/sign-in", appUrl).toString()),
      name: "App",
      port: readRequiredEnv(env.HARNESS_APP_PORT, "HARNESS_APP_PORT"),
      serviceName: readRequiredEnv(env.HARNESS_APP_SERVICE_NAME, "HARNESS_APP_SERVICE_NAME"),
      url: appUrl,
    },
    {
      command: ["pnpm", "--filter", "web", "start:next"],
      isReady: () => isBrowserAppReady(webUrl),
      name: "Web",
      port: readRequiredEnv(env.HARNESS_WEB_PORT, "HARNESS_WEB_PORT"),
      serviceName: readRequiredEnv(env.HARNESS_WEB_SERVICE_NAME, "HARNESS_WEB_SERVICE_NAME"),
      url: webUrl,
    },
  ]
}

function readRequiredEnv(value: string | undefined, key: string): string {
  if (value === undefined || value.length === 0) {
    throw new Error(`Missing ${key}. Run pnpm runtime:setup before pnpm test:e2e.`)
  }

  return value
}

function readRequiredUrl(value: string | undefined, key: string): string {
  return new URL(readRequiredEnv(value, key)).toString().replace(/\/$/, "")
}

async function isApiReady(baseUrl: string): Promise<boolean> {
  try {
    const response = await fetch(new URL("/health", baseUrl))
    const body: unknown = await response.json()

    return response.ok && isUnknownRecord(body) && body.ok === true && body.service === "api"
  } catch {
    return false
  }
}

function isUnknownRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

async function isBrowserAppReady(baseUrl: string): Promise<boolean> {
  try {
    const response = await fetch(baseUrl)

    return response.ok && (await response.text()).includes("<!DOCTYPE html>")
  } catch {
    return false
  }
}

function spawnManagedService(service: ManagedService): ChildProcess {
  const child = spawn(
    "pnpm",
    [
      "exec",
      "portless",
      service.serviceName,
      "--force",
      "--app-port",
      service.port,
      "--",
      ...service.command,
    ],
    {
      cwd: repoRoot,
      stdio: ["ignore", "pipe", "pipe"],
    }
  )

  child.stdout.on("data", (chunk: Buffer) => {
    if (!suppressManagedServiceOutput) {
      process.stdout.write(chunk)
    }
  })
  child.stderr.on("data", (chunk: Buffer) => {
    if (!suppressManagedServiceOutput) {
      process.stderr.write(chunk)
    }
  })

  return child
}

async function waitForServiceReady(service: ManagedService, child: ChildProcess): Promise<void> {
  const startedAt = Date.now()
  const timeoutMs = 60_000
  let exitResult: CommandResult | undefined
  let spawnFailed = false

  child.once("exit", (code, signal) => {
    exitResult = { code, signal }
  })
  child.once("error", () => {
    spawnFailed = true
  })

  while (Date.now() - startedAt < timeoutMs) {
    if (await service.isReady()) {
      process.stdout.write(`${service.name} app e2e target is ready: ${service.url}\n`)
      return
    }

    if (spawnFailed || exitResult || child.exitCode !== null || child.signalCode !== null) {
      const exitCode = exitResult?.code ?? child.exitCode
      const signal = exitResult?.signal ?? child.signalCode
      throw new E2eLauncherServiceError({
        category: "launcher-service",
        operation: "service-readiness",
        service: service.name,
        ...(exitCode === null || exitCode === undefined ? {} : { exitCode }),
        ...(signal === null || signal === undefined ? {} : { signal }),
      })
    }

    await delay(250)
  }

  throw new E2eLauncherServiceError({
    category: "launcher-service",
    operation: "service-readiness",
    service: service.name,
    timeoutMs,
  })
}

async function stopManagedService(child: ChildProcess): Promise<void> {
  suppressManagedServiceOutput = true

  if (child.exitCode !== null || child.signalCode !== null) {
    return
  }

  child.kill("SIGTERM")

  await Promise.race([
    onceExit(child),
    delay(3_000).then(() => {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill("SIGKILL")
      }

      return undefined
    }),
  ])
}

async function runRequiredCommand(command: string, args: string[]): Promise<void> {
  const result = await runCommand(command, args)

  if (result.code !== 0) {
    throw new E2eLauncherServiceError({
      category: "launcher-service",
      operation: "required-command",
      ...(result.code === null ? {} : { exitCode: result.code }),
      ...(result.signal === null ? {} : { signal: result.signal }),
    })
  }
}

function runCommand(command: string, args: string[]): Promise<CommandResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: repoRoot,
      stdio: "inherit",
    })

    child.on("error", () => {
      reject(
        new E2eLauncherServiceError({
          category: "launcher-service",
          operation: "spawn-command",
        })
      )
    })
    child.on("exit", (code, signal) => {
      resolve({ code, signal })
    })
  })
}

function onceExit(child: ChildProcess): Promise<CommandResult> {
  return new Promise((resolve) => {
    child.once("exit", (code, signal) => {
      resolve({ code, signal })
    })
  })
}

void main().catch((error: unknown) => {
  process.stderr.write(`${formatE2eRunnerFailure(error)}\n`)
  process.exitCode = 1
})
