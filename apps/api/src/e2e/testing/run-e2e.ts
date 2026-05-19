import { spawn, type ChildProcess } from "node:child_process"
import { setTimeout as delay } from "node:timers/promises"
import { fileURLToPath } from "node:url"

const repoRoot = fileURLToPath(new URL("../../../../..", import.meta.url))
const apiUrl = readRequiredUrl("HARNESS_API_URL")
const apiServiceName = readRequiredEnv("HARNESS_API_SERVICE_NAME")
let suppressManagedApiOutput = false

type CommandResult = {
  code: number | null
  signal: NodeJS.Signals | null
}

async function main(): Promise<void> {
  let managedApi: ChildProcess | undefined

  try {
    if (await isApiReady(apiUrl)) {
      process.stdout.write(`API e2e target is ready: ${apiUrl}\n`)
    } else {
      process.stdout.write(
        `API e2e target is not ready at ${apiUrl}; starting the API service.\n`
      )
      await runRequiredCommand("pnpm", ["portless:proxy:start"])
      managedApi = spawnManagedApi()
      await waitForApiReady(apiUrl, managedApi)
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
    if (managedApi) {
      await stopManagedApi(managedApi)
    }
  }
}

function readRequiredEnv(key: string): string {
  const value = process.env[key]

  if (!value) {
    throw new Error(
      `Missing ${key}. Run pnpm runtime:setup before pnpm test:e2e.`
    )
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

    const body = (await response.json()) as { ok?: unknown; service?: unknown }

    return body.ok === true && body.service === "api"
  } catch {
    return false
  }
}

function spawnManagedApi(): ChildProcess {
  const child = spawn(
    "pnpm",
    [
      "exec",
      "portless",
      apiServiceName,
      "--force",
      "--",
      "pnpm",
      "--filter",
      "api",
      "dev:server",
    ],
    {
      cwd: repoRoot,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    }
  )

  child.stdout?.on("data", (chunk: Buffer) => {
    if (!suppressManagedApiOutput) {
      process.stdout.write(chunk)
    }
  })
  child.stderr?.on("data", (chunk: Buffer) => {
    if (!suppressManagedApiOutput) {
      process.stderr.write(chunk)
    }
  })

  return child
}

async function waitForApiReady(
  baseUrl: string,
  child: ChildProcess
): Promise<void> {
  const startedAt = Date.now()
  const timeoutMs = 30_000
  let exitResult: CommandResult | undefined

  child.once("exit", (code, signal) => {
    exitResult = { code, signal }
  })

  while (Date.now() - startedAt < timeoutMs) {
    if (await isApiReady(baseUrl)) {
      process.stdout.write(`API e2e target is ready: ${baseUrl}\n`)
      return
    }

    if (exitResult) {
      throw new Error(
        `API service exited before becoming ready. Exit code: ${exitResult.code ?? "null"}, signal: ${exitResult.signal ?? "null"}.`
      )
    }

    await delay(250)
  }

  throw new Error(`API service did not become ready within ${timeoutMs}ms.`)
}

async function stopManagedApi(child: ChildProcess): Promise<void> {
  suppressManagedApiOutput = true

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
    }),
  ])
}

async function runRequiredCommand(
  command: string,
  args: string[]
): Promise<void> {
  const result = await runCommand(command, args)

  if (result.code !== 0) {
    throw new Error(
      `${command} ${args.join(" ")} failed with exit code ${result.code ?? "null"}.`
    )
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

void main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : error}\n`)
  process.exitCode = 1
})
