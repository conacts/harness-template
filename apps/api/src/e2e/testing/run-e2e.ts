import { spawn, type ChildProcess } from "node:child_process"
import { setTimeout as delay } from "node:timers/promises"
import { fileURLToPath } from "node:url"

const repoRoot = fileURLToPath(new URL("../../../../..", import.meta.url))
let suppressManagedServiceOutput = false

type ManagedService = {
  command: string[]
  name: string
  port: string
  serviceName: string
  url: string
  isReady: () => Promise<boolean>
}

type CommandResult = {
  code: number | null
  signal: NodeJS.Signals | null
}

async function main(): Promise<void> {
  const services = createManagedServices()
  const managedServices: ChildProcess[] = []

  try {
    const readyState = await Promise.all(services.map((service) => service.isReady()))

    if (readyState.includes(false)) {
      await runRequiredCommand("pnpm", ["portless:proxy:start"])
    }

    for (const [index, service] of services.entries()) {
      if (readyState[index] === true) {
        process.stdout.write(`${service.name} e2e target is ready: ${service.url}\n`)
        continue
      }

      process.stdout.write(
        `${service.name} e2e target is not ready at ${service.url}; starting the service.\n`
      )
      const child = spawnManagedService(service)
      managedServices.push(child)
      await waitForServiceReady(service, child)
    }

    const result = await runCommand("pnpm", [
      "--filter",
      "api",
      "exec",
      "vitest",
      "run",
      "--config",
      "vitest.e2e.config.ts",
    ])

    process.exitCode = result.code ?? 1
  } finally {
    for (const child of managedServices.reverse()) {
      await stopManagedService(child)
    }
  }
}

function readRequiredEnv(key: string): string {
  const value = process.env[key]

  if (value === undefined || value.length === 0) {
    throw new Error(`Missing ${key}. Run pnpm runtime:setup before pnpm test:e2e.`)
  }

  return value
}

function readRequiredUrl(key: string): string {
  const value = readRequiredEnv(key)

  return new URL(value).toString().replace(/\/$/, "")
}

async function isApiReady(baseUrl: string): Promise<boolean> {
  try {
    const response = await fetch(new URL("/health", baseUrl))

    if (!response.ok) {
      return false
    }

    const body: unknown = await response.json()

    return isUnknownRecord(body) && body.ok === true && body.service === "api"
  } catch {
    return false
  }
}

function isUnknownRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function createManagedServices(): ManagedService[] {
  const apiUrl = readRequiredUrl("HARNESS_API_URL")

  return [
    {
      command: ["pnpm", "--filter", "api", "dev:server"],
      isReady: () => isApiReady(apiUrl),
      name: "API",
      port: readRequiredEnv("HARNESS_API_PORT"),
      serviceName: readRequiredEnv("HARNESS_API_SERVICE_NAME"),
      url: apiUrl,
    },
  ]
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
      env: process.env,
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
  const timeoutMs = 30_000
  let exitResult: CommandResult | undefined

  child.once("exit", (code, signal) => {
    exitResult = { code, signal }
  })

  while (Date.now() - startedAt < timeoutMs) {
    if (await service.isReady()) {
      process.stdout.write(`${service.name} e2e target is ready: ${service.url}\n`)
      return
    }

    if (exitResult) {
      throw new Error(
        `${service.name} service exited before becoming ready. Exit code: ${exitResult.code ?? "null"}, signal: ${exitResult.signal ?? "null"}.`
      )
    }

    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(
        `${service.name} service exited before becoming ready. Exit code: ${child.exitCode ?? "null"}, signal: ${child.signalCode ?? "null"}.`
      )
    }

    await delay(250)
  }

  throw new Error(`${service.name} service did not become ready within ${timeoutMs}ms.`)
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
    throw new Error(`${command} ${args.join(" ")} failed with exit code ${result.code ?? "null"}.`)
  }
}

function runCommand(command: string, args: string[]): Promise<CommandResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: repoRoot,
      env: process.env,
      stdio: "inherit",
    })

    child.on("error", reject)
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
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exitCode = 1
})
