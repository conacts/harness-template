import { execFileSync } from "node:child_process"
import fs from "node:fs"
import net from "node:net"

import pg from "pg"

import { type HarnessContext } from "./context.js"
import { parseEnvFile, redactUrl } from "./env.js"
import {
  REQUIRED_RUNTIME_ENV_KEYS,
  createHarnessRuntimeEnv,
} from "./runtime-env.js"

const { Client } = pg

export type ToolName = "d3k" | "git" | "node" | "pnpm" | "portless" | "turbo"

export type ToolSpec = {
  args: string[]
  command: string
  displayCommand: string
  name: ToolName
}

const TOOL_SPECS: ToolSpec[] = [
  {
    args: ["--version"],
    command: "node",
    displayCommand: "node --version",
    name: "node",
  },
  {
    args: ["--version"],
    command: "pnpm",
    displayCommand: "pnpm --version",
    name: "pnpm",
  },
  {
    args: ["--version"],
    command: "git",
    displayCommand: "git --version",
    name: "git",
  },
  {
    args: ["exec", "turbo", "--version"],
    command: "pnpm",
    displayCommand: "pnpm exec turbo --version",
    name: "turbo",
  },
  {
    args: ["exec", "d3k", "--version"],
    command: "pnpm",
    displayCommand: "pnpm exec d3k --version",
    name: "d3k",
  },
  {
    args: ["exec", "portless", "--version"],
    command: "pnpm",
    displayCommand: "pnpm exec portless --version",
    name: "portless",
  },
]

export type PostgresDoctorStatus =
  | "connected"
  | "invalid-url"
  | "missing-database"
  | "unreachable"
  | "unknown-error"

export type HarnessDoctorReport = {
  ok: boolean
  config: {
    projectName: string
    stateDir: string
  }
  files: {
    browserProfile: boolean
    resolvedEnv: boolean
    workspaceEnv: boolean
    workspaceJson: boolean
  }
  manifest: {
    error: string | null
    exists: boolean
    matchesCurrentContext: boolean
    mismatchedKeys: string[]
    validJson: boolean
  }
  postgres: {
    databaseName: string
    databaseUrl: string
    error: string | null
    reachable: boolean
    status: PostgresDoctorStatus
    urlValid: boolean
  }
  repoRoot: string
  resources: {
    apiDirectUrl: string
    apiHost: string
    apiPort: number
    apiServiceName: string
    apiUrl: string
    appDirectUrl: string
    appHost: string
    appPort: number
    appServiceName: string
    appUrl: string
    browserProfilePath: string
    studioDirectUrl: string
    studioHost: string
    studioPort: number
    studioServiceName: string
    studioUrl: string
  }
  runtimeEnv: {
    error: string | null
    exists: boolean
    mismatchedKeys: string[]
    missingKeys: string[]
    valid: boolean
  }
  services: {
    api: DirectServiceDoctorReport
    app: DirectServiceDoctorReport
    studio: DirectServiceDoctorReport
  }
  tools: Record<ToolName, ToolDoctorReport>
  workspace: {
    gitBranch: string | null
    slug: string
  }
}

export type PostgresConnectionReport = {
  error: string | null
  reachable: boolean
  status: PostgresDoctorStatus
}

export type DirectServiceDoctorReport = {
  directUrl: string
  error: string | null
  listening: boolean
  port: number
  status: DirectServiceStatus
}

export type DirectServiceStatus = "closed" | "error" | "listening" | "timeout"

export type TcpPortReport = {
  error: string | null
  listening: boolean
  status: DirectServiceStatus
}

export type ToolDoctorReport = {
  available: boolean
  command: string
  error: string | null
  version: string | null
}

export type PostgresChecker = (
  databaseUrl: string
) => Promise<PostgresConnectionReport>

export type TcpPortChecker = (options: {
  host: string
  port: number
  timeoutMs: number
}) => Promise<TcpPortReport>

export type ToolChecker = (
  spec: ToolSpec,
  context: HarnessContext
) => ToolDoctorReport

export async function createDoctorReport(
  context: HarnessContext,
  options: {
    checkPostgres?: PostgresChecker
    checkTcpPort?: TcpPortChecker
    checkTool?: ToolChecker
  } = {}
): Promise<HarnessDoctorReport> {
  const files = {
    browserProfile: fs.existsSync(context.paths.browserProfile),
    resolvedEnv: fs.existsSync(context.paths.resolvedEnv),
    workspaceEnv: fs.existsSync(context.paths.workspaceEnv),
    workspaceJson: fs.existsSync(context.paths.workspaceJson),
  }
  const runtimeEnv = inspectRuntimeEnv(context)
  const manifest = inspectWorkspaceManifest(context)
  const tools = checkRequiredTools(context, options.checkTool ?? checkTool)
  const services = await checkDirectServices(
    context,
    options.checkTcpPort ?? checkTcpPort
  )
  const urlValid = isPostgresUrl(context.resources.databaseUrl)
  const postgresConnection = await (
    options.checkPostgres ?? checkPostgresConnection
  )(context.resources.databaseUrl)

  return {
    ok:
      Object.values(files).every(Boolean) &&
      runtimeEnv.valid &&
      runtimeEnv.mismatchedKeys.length === 0 &&
      manifest.validJson &&
      manifest.matchesCurrentContext &&
      Object.values(tools).every((tool) => tool.available) &&
      urlValid &&
      postgresConnection.reachable,
    config: {
      projectName: context.config.projectName,
      stateDir: context.paths.stateDir,
    },
    files,
    manifest,
    postgres: {
      databaseName: context.resources.databaseName,
      databaseUrl: redactUrl(context.resources.databaseUrl),
      error: postgresConnection.error,
      reachable: postgresConnection.reachable,
      status: postgresConnection.status,
      urlValid,
    },
    repoRoot: context.repoRoot,
    resources: {
      apiDirectUrl: context.resources.apiDirectUrl,
      apiHost: context.resources.apiHost,
      apiPort: context.resources.apiPort,
      apiServiceName: context.resources.apiServiceName,
      apiUrl: context.resources.apiUrl,
      appDirectUrl: context.resources.appDirectUrl,
      appHost: context.resources.appHost,
      appPort: context.resources.appPort,
      appServiceName: context.resources.appServiceName,
      appUrl: context.resources.appUrl,
      browserProfilePath: context.resources.browserProfilePath,
      studioDirectUrl: context.resources.studioDirectUrl,
      studioHost: context.resources.studioHost,
      studioPort: context.resources.studioPort,
      studioServiceName: context.resources.studioServiceName,
      studioUrl: context.resources.studioUrl,
    },
    runtimeEnv,
    services,
    tools,
    workspace: {
      gitBranch: context.workspace.gitBranch ?? null,
      slug: context.workspace.slug,
    },
  }
}

async function checkDirectServices(
  context: HarnessContext,
  checkPort: TcpPortChecker
): Promise<HarnessDoctorReport["services"]> {
  const [api, app, studio] = await Promise.all([
    checkDirectService(
      context.resources.apiDirectUrl,
      context.resources.apiPort
    ),
    checkDirectService(
      context.resources.appDirectUrl,
      context.resources.appPort
    ),
    checkDirectService(
      context.resources.studioDirectUrl,
      context.resources.studioPort
    ),
  ])

  return {
    api,
    app,
    studio,
  }

  async function checkDirectService(
    directUrl: string,
    port: number
  ): Promise<DirectServiceDoctorReport> {
    const result = await checkPort({
      host: "127.0.0.1",
      port,
      timeoutMs: 250,
    })

    return {
      directUrl,
      error: result.error,
      listening: result.listening,
      port,
      status: result.status,
    }
  }
}

function checkRequiredTools(
  context: HarnessContext,
  check: ToolChecker
): Record<ToolName, ToolDoctorReport> {
  return Object.fromEntries(
    TOOL_SPECS.map((spec) => [spec.name, check(spec, context)])
  ) as Record<ToolName, ToolDoctorReport>
}

function checkTool(spec: ToolSpec, context: HarnessContext): ToolDoctorReport {
  try {
    const version = execFileSync(spec.command, spec.args, {
      cwd: context.repoRoot,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim()

    return {
      available: true,
      command: spec.displayCommand,
      error: null,
      version,
    }
  } catch (error) {
    return {
      available: false,
      command: spec.displayCommand,
      error: error instanceof Error ? error.message : String(error),
      version: null,
    }
  }
}

function inspectRuntimeEnv(
  context: HarnessContext
): HarnessDoctorReport["runtimeEnv"] {
  if (!fs.existsSync(context.paths.resolvedEnv)) {
    return {
      error: `Resolved env is missing at ${context.paths.resolvedEnv}.`,
      exists: false,
      mismatchedKeys: [],
      missingKeys: [...REQUIRED_RUNTIME_ENV_KEYS],
      valid: false,
    }
  }

  const env = parseEnvFile(fs.readFileSync(context.paths.resolvedEnv, "utf8"))
  const missingKeys = REQUIRED_RUNTIME_ENV_KEYS.filter((key) => !env[key])
  const mismatchedKeys = REQUIRED_RUNTIME_ENV_KEYS.filter(
    (key) => env[key] !== context.env.resolved[key]
  )

  try {
    createHarnessRuntimeEnv(env)

    return {
      error: null,
      exists: true,
      mismatchedKeys,
      missingKeys,
      valid: missingKeys.length === 0,
    }
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : String(error),
      exists: true,
      mismatchedKeys,
      missingKeys,
      valid: false,
    }
  }
}

function inspectWorkspaceManifest(
  context: HarnessContext
): HarnessDoctorReport["manifest"] {
  if (!fs.existsSync(context.paths.workspaceJson)) {
    return {
      error: `Workspace manifest is missing at ${context.paths.workspaceJson}.`,
      exists: false,
      matchesCurrentContext: false,
      mismatchedKeys: [],
      validJson: false,
    }
  }

  try {
    const manifest = JSON.parse(
      fs.readFileSync(context.paths.workspaceJson, "utf8")
    ) as unknown
    const expected = {
      "paths.browserProfile": context.paths.browserProfile,
      "paths.resolvedEnv": context.paths.resolvedEnv,
      "paths.stateDir": context.paths.stateDir,
      "paths.workspaceEnv": context.paths.workspaceEnv,
      "paths.workspaceJson": context.paths.workspaceJson,
      "resources.apiDirectUrl": context.resources.apiDirectUrl,
      "resources.apiServiceName": context.resources.apiServiceName,
      "resources.apiUrl": context.resources.apiUrl,
      "resources.appDirectUrl": context.resources.appDirectUrl,
      "resources.appServiceName": context.resources.appServiceName,
      "resources.appUrl": context.resources.appUrl,
      "resources.databaseName": context.resources.databaseName,
      "resources.databaseUrl": redactUrl(context.resources.databaseUrl),
      "resources.studioDirectUrl": context.resources.studioDirectUrl,
      "resources.studioServiceName": context.resources.studioServiceName,
      "resources.studioUrl": context.resources.studioUrl,
      "workspace.gitBranch": context.workspace.gitBranch ?? null,
      "workspace.slug": context.workspace.slug,
    }
    const mismatchedKeys = Object.entries(expected)
      .filter(
        ([key, expectedValue]) => getJsonPath(manifest, key) !== expectedValue
      )
      .map(([key]) => key)

    return {
      error: null,
      exists: true,
      matchesCurrentContext: mismatchedKeys.length === 0,
      mismatchedKeys,
      validJson: true,
    }
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : String(error),
      exists: true,
      matchesCurrentContext: false,
      mismatchedKeys: [],
      validJson: false,
    }
  }
}

function getJsonPath(value: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((current, segment) => {
    if (typeof current !== "object" || current === null) {
      return undefined
    }

    return (current as Record<string, unknown>)[segment]
  }, value)
}

function checkTcpPort(options: {
  host: string
  port: number
  timeoutMs: number
}): Promise<TcpPortReport> {
  return new Promise((resolve) => {
    const socket = net.createConnection({
      host: options.host,
      port: options.port,
    })
    let settled = false

    const finish = (report: TcpPortReport) => {
      if (settled) {
        return
      }

      settled = true
      socket.destroy()
      resolve(report)
    }

    socket.setTimeout(options.timeoutMs)
    socket.once("connect", () =>
      finish({
        error: null,
        listening: true,
        status: "listening",
      })
    )
    socket.once("timeout", () =>
      finish({
        error: `Timed out after ${options.timeoutMs}ms.`,
        listening: false,
        status: "timeout",
      })
    )
    socket.once("error", (error) => {
      const code = getErrorCode(error)

      finish({
        error: code === "ECONNREFUSED" ? null : error.message,
        listening: false,
        status: code === "ECONNREFUSED" ? "closed" : "error",
      })
    })
  })
}

export async function checkPostgresConnection(
  databaseUrl: string
): Promise<PostgresConnectionReport> {
  if (!isPostgresUrl(databaseUrl)) {
    return {
      error: "DATABASE_URL must be a valid postgres:// or postgresql:// URL.",
      reachable: false,
      status: "invalid-url",
    }
  }

  const client = new Client({
    connectionString: databaseUrl,
    connectionTimeoutMillis: 2000,
  })

  try {
    await client.connect()
    await client.query("select 1")

    return {
      error: null,
      reachable: true,
      status: "connected",
    }
  } catch (error) {
    return {
      error: formatPostgresError(error, databaseUrl),
      reachable: false,
      status: classifyPostgresError(error),
    }
  } finally {
    await client.end().catch(() => undefined)
  }
}

export function classifyPostgresError(error: unknown): PostgresDoctorStatus {
  const code = getErrorCode(error)

  if (code === "3D000") {
    return "missing-database"
  }

  if (
    code === "ECONNREFUSED" ||
    code === "ENOTFOUND" ||
    code === "ETIMEDOUT" ||
    code === "EHOSTUNREACH"
  ) {
    return "unreachable"
  }

  return "unknown-error"
}

function formatPostgresError(error: unknown, databaseUrl: string): string {
  const message = error instanceof Error ? error.message : String(error)

  return message.replaceAll(databaseUrl, redactUrl(databaseUrl))
}

function getErrorCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return undefined
  }

  const code = (error as { code?: unknown }).code

  return typeof code === "string" ? code : undefined
}

function isPostgresUrl(value: string): boolean {
  try {
    const url = new URL(value)

    return url.protocol === "postgres:" || url.protocol === "postgresql:"
  } catch {
    return false
  }
}
