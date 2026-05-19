import { execFileSync } from "node:child_process"
import fs from "node:fs"
import http from "node:http"
import https from "node:https"
import net from "node:net"
import os from "node:os"
import path from "node:path"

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

export type MigrationDoctorStatus =
  | "ahead"
  | "current"
  | "missing-journal"
  | "missing-table"
  | "pending"
  | "unreachable"
  | "unknown-error"

export type PortlessProxyStatus =
  | "invalid-state"
  | "running"
  | "stale-pid"
  | "stopped"
  | "unreachable"

export type PortlessRouteStatus =
  | "invalid-route"
  | "not-registered"
  | "registered"
  | "stale"

export type ServiceUrlStatus =
  | "error"
  | "not-registered"
  | "reachable"
  | "stale-route"
  | "timeout"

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
  migrations: MigrationDoctorReport
  portless: PortlessDoctorReport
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
    emailDirectUrl: string
    emailHost: string
    emailPort: number
    emailServiceName: string
    emailUrl: string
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
    email: DirectServiceDoctorReport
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

export type MigrationDoctorReport = {
  appliedCount: number | null
  current: boolean
  error: string | null
  expectedCount: number | null
  latestAppliedAt: number | null
  latestExpectedAt: number | null
  status: MigrationDoctorStatus
}

export type PortlessDoctorReport = {
  proxy: {
    error: string | null
    pid: number | null
    port: number | null
    running: boolean
    stateDir: string
    status: PortlessProxyStatus
    tls: boolean | null
  }
  routes: {
    api: PortlessRouteDoctorReport
    app: PortlessRouteDoctorReport
    email: PortlessRouteDoctorReport
    error: string | null
    exists: boolean
    studio: PortlessRouteDoctorReport
    validJson: boolean
  }
  serviceUrls: {
    api: ServiceUrlDoctorReport
    app: ServiceUrlDoctorReport
    email: ServiceUrlDoctorReport
    studio: ServiceUrlDoctorReport
  }
}

export type PortlessRouteDoctorReport = {
  hostname: string
  pid: number | null
  port: number | null
  portListening: boolean | null
  processAlive: boolean | null
  registered: boolean
  stale: boolean
  status: PortlessRouteStatus
}

export type ServiceUrlDoctorReport = {
  error: string | null
  reachable: boolean
  status: ServiceUrlStatus
  statusCode: number | null
  url: string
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

export type MigrationsChecker = (options: {
  databaseUrl: string
  repoRoot: string
}) => Promise<MigrationDoctorReport>

export type PortlessChecker = (
  context: HarnessContext
) => Promise<PortlessDoctorReport>

export type TcpPortChecker = (options: {
  host: string
  port: number
  timeoutMs: number
}) => Promise<TcpPortReport>

export type ToolChecker = (
  spec: ToolSpec,
  context: HarnessContext
) => ToolDoctorReport

type ServiceUrlChecker = (options: {
  timeoutMs: number
  url: string
}) => Promise<ServiceUrlDoctorReport>

export async function createDoctorReport(
  context: HarnessContext,
  options: {
    checkMigrations?: MigrationsChecker
    checkPostgres?: PostgresChecker
    checkPortless?: PortlessChecker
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
  const [migrations, portless] = await Promise.all([
    (options.checkMigrations ?? checkDrizzleMigrations)({
      databaseUrl: context.resources.databaseUrl,
      repoRoot: context.repoRoot,
    }),
    options.checkPortless
      ? options.checkPortless(context)
      : checkPortlessState(context, {
          checkPort: options.checkTcpPort ?? checkTcpPort,
          checkUrl: checkServiceUrl,
        }),
  ])

  return {
    ok:
      Object.values(files).every(Boolean) &&
      runtimeEnv.valid &&
      runtimeEnv.mismatchedKeys.length === 0 &&
      manifest.validJson &&
      manifest.matchesCurrentContext &&
      Object.values(tools).every((tool) => tool.available) &&
      urlValid &&
      postgresConnection.reachable &&
      migrations.current,
    config: {
      projectName: context.config.projectName,
      stateDir: context.paths.stateDir,
    },
    files,
    manifest,
    migrations,
    portless,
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
      emailDirectUrl: context.resources.emailDirectUrl,
      emailHost: context.resources.emailHost,
      emailPort: context.resources.emailPort,
      emailServiceName: context.resources.emailServiceName,
      emailUrl: context.resources.emailUrl,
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
  const [api, app, email, studio] = await Promise.all([
    checkDirectService(
      context.resources.apiDirectUrl,
      context.resources.apiPort
    ),
    checkDirectService(
      context.resources.appDirectUrl,
      context.resources.appPort
    ),
    checkDirectService(
      context.resources.emailDirectUrl,
      context.resources.emailPort
    ),
    checkDirectService(
      context.resources.studioDirectUrl,
      context.resources.studioPort
    ),
  ])

  return {
    api,
    app,
    email,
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

async function checkPortlessState(
  context: HarnessContext,
  options: {
    checkPort: TcpPortChecker
    checkUrl: ServiceUrlChecker
  }
): Promise<PortlessDoctorReport> {
  const stateDir =
    process.env.PORTLESS_STATE_DIR ?? path.join(os.homedir(), ".portless")
  const proxy = await inspectPortlessProxy(stateDir, options.checkPort)
  const routes = await inspectPortlessRoutes(
    context,
    stateDir,
    options.checkPort
  )
  const [api, app, email, studio] = await Promise.all([
    checkCanonicalServiceUrl(context.resources.apiUrl, routes.api, options),
    checkCanonicalServiceUrl(context.resources.appUrl, routes.app, options),
    checkCanonicalServiceUrl(context.resources.emailUrl, routes.email, options),
    checkCanonicalServiceUrl(
      context.resources.studioUrl,
      routes.studio,
      options
    ),
  ])

  return {
    proxy,
    routes,
    serviceUrls: {
      api,
      app,
      email,
      studio,
    },
  }
}

async function inspectPortlessProxy(
  stateDir: string,
  checkPort: TcpPortChecker
): Promise<PortlessDoctorReport["proxy"]> {
  const pidPath = path.join(stateDir, "proxy.pid")
  const portPath = path.join(stateDir, "proxy.port")
  const tlsPath = path.join(stateDir, "proxy.tls")
  const pid = readIntegerFile(pidPath)
  const port = readIntegerFile(portPath)
  const tls = readBooleanFlagFile(tlsPath)

  if (pid === null && port === null) {
    return {
      error: `Portless proxy state is missing at ${stateDir}.`,
      pid: null,
      port: null,
      running: false,
      stateDir,
      status: "stopped",
      tls,
    }
  }

  if (pid === null || port === null) {
    return {
      error: "Portless proxy state is incomplete.",
      pid,
      port,
      running: false,
      stateDir,
      status: "invalid-state",
      tls,
    }
  }

  const pidAlive = processExists(pid)
  const portReport = await checkPort({
    host: "127.0.0.1",
    port,
    timeoutMs: 250,
  })
  const running = pidAlive && portReport.listening

  return {
    error: running
      ? null
      : !pidAlive
        ? `Portless proxy PID ${pid} is not running.`
        : portReport.error,
    pid,
    port,
    running,
    stateDir,
    status: running ? "running" : pidAlive ? "unreachable" : "stale-pid",
    tls,
  }
}

async function inspectPortlessRoutes(
  context: HarnessContext,
  stateDir: string,
  checkPort: TcpPortChecker
): Promise<PortlessDoctorReport["routes"]> {
  const routesPath = path.join(stateDir, "routes.json")

  if (!fs.existsSync(routesPath)) {
    return {
      api: createMissingPortlessRoute(context.resources.apiHost),
      app: createMissingPortlessRoute(context.resources.appHost),
      email: createMissingPortlessRoute(context.resources.emailHost),
      error: `Portless routes are missing at ${routesPath}.`,
      exists: false,
      studio: createMissingPortlessRoute(context.resources.studioHost),
      validJson: false,
    }
  }

  try {
    const routes = parsePortlessRoutes(
      JSON.parse(fs.readFileSync(routesPath, "utf8"))
    )
    const [api, app, email, studio] = await Promise.all([
      inspectPortlessRoute(context.resources.apiHost, routes, checkPort),
      inspectPortlessRoute(context.resources.appHost, routes, checkPort),
      inspectPortlessRoute(context.resources.emailHost, routes, checkPort),
      inspectPortlessRoute(context.resources.studioHost, routes, checkPort),
    ])

    return {
      api,
      app,
      email,
      error: null,
      exists: true,
      studio,
      validJson: true,
    }
  } catch (error) {
    return {
      api: createMissingPortlessRoute(context.resources.apiHost),
      app: createMissingPortlessRoute(context.resources.appHost),
      email: createMissingPortlessRoute(context.resources.emailHost),
      error: error instanceof Error ? error.message : String(error),
      exists: true,
      studio: createMissingPortlessRoute(context.resources.studioHost),
      validJson: false,
    }
  }
}

async function inspectPortlessRoute(
  hostname: string,
  routes: PortlessRouteRecord[],
  checkPort: TcpPortChecker
): Promise<PortlessRouteDoctorReport> {
  const route = routes.find((candidate) => candidate.hostname === hostname)

  if (!route) {
    return createMissingPortlessRoute(hostname)
  }

  if (route.pid === null || route.port === null) {
    return {
      hostname,
      pid: route.pid,
      port: route.port,
      portListening: null,
      processAlive: null,
      registered: true,
      stale: true,
      status: "invalid-route",
    }
  }

  const processAlive = route.pid > 0 ? processExists(route.pid) : true
  const portReport = await checkPort({
    host: "127.0.0.1",
    port: route.port,
    timeoutMs: 250,
  })
  const stale = !processAlive || !portReport.listening

  return {
    hostname,
    pid: route.pid,
    port: route.port,
    portListening: portReport.listening,
    processAlive,
    registered: true,
    stale,
    status: stale ? "stale" : "registered",
  }
}

function createMissingPortlessRoute(
  hostname: string
): PortlessRouteDoctorReport {
  return {
    hostname,
    pid: null,
    port: null,
    portListening: null,
    processAlive: null,
    registered: false,
    stale: false,
    status: "not-registered",
  }
}

async function checkCanonicalServiceUrl(
  url: string,
  route: PortlessRouteDoctorReport,
  options: {
    checkUrl: ServiceUrlChecker
  }
): Promise<ServiceUrlDoctorReport> {
  if (!route.registered) {
    return {
      error: "Portless route is not registered.",
      reachable: false,
      status: "not-registered",
      statusCode: null,
      url,
    }
  }

  if (route.stale) {
    return {
      error: "Portless route is stale.",
      reachable: false,
      status: "stale-route",
      statusCode: null,
      url,
    }
  }

  return options.checkUrl({
    timeoutMs: 1000,
    url,
  })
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
      "resources.emailDirectUrl": context.resources.emailDirectUrl,
      "resources.emailServiceName": context.resources.emailServiceName,
      "resources.emailUrl": context.resources.emailUrl,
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

async function checkServiceUrl(options: {
  timeoutMs: number
  url: string
}): Promise<ServiceUrlDoctorReport> {
  let parsedUrl: URL

  try {
    parsedUrl = new URL(options.url)
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : String(error),
      reachable: false,
      status: "error",
      statusCode: null,
      url: options.url,
    }
  }

  const requestModule = parsedUrl.protocol === "https:" ? https : http

  return new Promise((resolve) => {
    const request = requestModule.request(
      parsedUrl,
      {
        method: "HEAD",
        rejectUnauthorized: false,
        timeout: options.timeoutMs,
      },
      (response) => {
        response.resume()
        resolve({
          error: null,
          reachable: true,
          status: "reachable",
          statusCode: response.statusCode ?? null,
          url: options.url,
        })
      }
    )

    request.once("timeout", () => {
      request.destroy()
      resolve({
        error: `Timed out after ${options.timeoutMs}ms.`,
        reachable: false,
        status: "timeout",
        statusCode: null,
        url: options.url,
      })
    })
    request.once("error", (error) => {
      resolve({
        error: error.message,
        reachable: false,
        status: "error",
        statusCode: null,
        url: options.url,
      })
    })
    request.end()
  })
}

export async function checkDrizzleMigrations(options: {
  databaseUrl: string
  repoRoot: string
}): Promise<MigrationDoctorReport> {
  const expected = readExpectedDrizzleMigrations(options.repoRoot)

  if (!expected.ok) {
    return {
      appliedCount: null,
      current: false,
      error: expected.error,
      expectedCount: null,
      latestAppliedAt: null,
      latestExpectedAt: null,
      status: "missing-journal",
    }
  }

  if (!isPostgresUrl(options.databaseUrl)) {
    return {
      appliedCount: null,
      current: false,
      error: "DATABASE_URL must be a valid postgres:// or postgresql:// URL.",
      expectedCount: expected.count,
      latestAppliedAt: null,
      latestExpectedAt: expected.latestCreatedAt,
      status: "unreachable",
    }
  }

  const client = new Client({
    connectionString: options.databaseUrl,
    connectionTimeoutMillis: 2000,
  })

  try {
    await client.connect()
    const result = await client.query<{
      applied_count: string
      latest_applied_at: string | null
    }>(
      [
        "select",
        "count(*)::text as applied_count,",
        "max(created_at)::text as latest_applied_at",
        "from public.__drizzle_migrations",
      ].join(" ")
    )
    const row = result.rows[0]
    const appliedCount = row ? Number(row.applied_count) : 0
    const latestAppliedAt = row?.latest_applied_at
      ? Number(row.latest_applied_at)
      : null
    const current =
      appliedCount === expected.count &&
      latestAppliedAt === expected.latestCreatedAt

    return {
      appliedCount,
      current,
      error: null,
      expectedCount: expected.count,
      latestAppliedAt,
      latestExpectedAt: expected.latestCreatedAt,
      status: current
        ? "current"
        : appliedCount > expected.count
          ? "ahead"
          : "pending",
    }
  } catch (error) {
    const code = getErrorCode(error)

    return {
      appliedCount: null,
      current: false,
      error: formatPostgresError(error, options.databaseUrl),
      expectedCount: expected.count,
      latestAppliedAt: null,
      latestExpectedAt: expected.latestCreatedAt,
      status:
        code === "42P01" ? "missing-table" : classifyMigrationError(error),
    }
  } finally {
    await client.end().catch(() => undefined)
  }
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

function classifyMigrationError(error: unknown): MigrationDoctorStatus {
  const postgresStatus = classifyPostgresError(error)

  return postgresStatus === "unreachable" ||
    postgresStatus === "missing-database" ||
    postgresStatus === "invalid-url"
    ? "unreachable"
    : "unknown-error"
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

type ExpectedDrizzleMigrationsResult =
  | {
      count: number
      latestCreatedAt: number | null
      ok: true
    }
  | {
      error: string
      ok: false
    }

function readExpectedDrizzleMigrations(
  repoRoot: string
): ExpectedDrizzleMigrationsResult {
  const journalPath = path.join(
    repoRoot,
    "packages",
    "db",
    "migrations",
    "meta",
    "_journal.json"
  )

  try {
    const journal = JSON.parse(fs.readFileSync(journalPath, "utf8")) as unknown

    if (
      typeof journal !== "object" ||
      journal === null ||
      !Array.isArray((journal as { entries?: unknown }).entries)
    ) {
      return {
        error: `Drizzle migration journal is invalid at ${journalPath}.`,
        ok: false,
      }
    }

    const entries = (journal as { entries: unknown[] }).entries
    const createdAtValues = entries.map((entry) => {
      if (
        typeof entry !== "object" ||
        entry === null ||
        typeof (entry as { when?: unknown }).when !== "number"
      ) {
        throw new Error(
          `Drizzle migration journal is invalid at ${journalPath}.`
        )
      }

      return (entry as { when: number }).when
    })

    return {
      count: entries.length,
      latestCreatedAt:
        createdAtValues.length > 0 ? Math.max(...createdAtValues) : null,
      ok: true,
    }
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : String(error),
      ok: false,
    }
  }
}

type PortlessRouteRecord = {
  hostname: string
  pid: number | null
  port: number | null
}

function parsePortlessRoutes(value: unknown): PortlessRouteRecord[] {
  if (!Array.isArray(value)) {
    throw new Error("Portless routes file must contain an array.")
  }

  return value.flatMap((route) => {
    if (typeof route !== "object" || route === null) {
      return []
    }

    const hostname = (route as { hostname?: unknown }).hostname
    const pid = (route as { pid?: unknown }).pid
    const port = (route as { port?: unknown }).port

    if (typeof hostname !== "string") {
      return []
    }

    return [
      {
        hostname,
        pid: typeof pid === "number" && Number.isInteger(pid) ? pid : null,
        port: typeof port === "number" && Number.isInteger(port) ? port : null,
      },
    ]
  })
}

function readIntegerFile(filePath: string): number | null {
  if (!fs.existsSync(filePath)) {
    return null
  }

  const value = Number(fs.readFileSync(filePath, "utf8").trim())

  return Number.isInteger(value) ? value : null
}

function readBooleanFlagFile(filePath: string): boolean | null {
  if (!fs.existsSync(filePath)) {
    return null
  }

  const value = fs.readFileSync(filePath, "utf8").trim()

  if (value === "1") {
    return true
  }

  if (value === "0") {
    return false
  }

  return null
}

function processExists(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    const code =
      typeof error === "object" && error !== null && "code" in error
        ? (error as { code?: unknown }).code
        : undefined

    return code === "EPERM"
  }
}
