import type { HarnessContext } from "../context.js"

export type ToolName = "git" | "node" | "pnpm" | "portless" | "turbo"

export type ToolSpec = {
  args: string[]
  command: string
  displayCommand: string
  name: ToolName
}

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
  | "misconfigured"
  | "running"
  | "stale-pid"
  | "stopped"
  | "unreachable"

export type PortlessRouteStatus = "invalid-route" | "not-registered" | "registered" | "stale"

export type ServiceUrlStatus = "error" | "not-registered" | "reachable" | "stale-route" | "timeout"

export type HarnessDoctorReport = {
  ok: boolean
  config: {
    projectName: string
    stateDir: string
  }
  files: {
    browserProfile: boolean
    privateSeed: boolean
    resourceLease: boolean
    resourceRegistry: boolean
    resolvedEnv: boolean
    workspaceEnv: boolean
    workspaceJson: boolean
  }
  localEnv: {
    exists: boolean
    ignoredKeys: string[]
    loadedKeys: string[]
    sourcePath: string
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
    recommendedFix: readonly string[]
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
    portlessProxyPort: number
    portlessProtocol: "http" | "https"
    studioBridgeDirectUrl: string
    studioBridgePort: number
    studioDrizzleUrl: string
    studioDirectUrl: string
    studioHost: string
    studioPort: number
    studioServiceName: string
    studioUrl: string
    webDirectUrl: string
    webHost: string
    webPort: number
    webServiceName: string
    webUrl: string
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
    web: DirectServiceDoctorReport
  }
  tools: Record<ToolName, ToolDoctorReport>
  workspace: {
    diagnostics: HarnessContext["workspace"]["diagnostics"]
    gitBranch: string | null
    resourceLeaseId: string
    slug: string
    source: HarnessContext["workspace"]["source"]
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
    expectedPort: number
    expectedTls: boolean
    pid: number | null
    port: number | null
    portMatches: boolean | null
    running: boolean
    stateDir: string
    status: PortlessProxyStatus
    tls: boolean | null
    tlsMatches: boolean | null
  }
  routes: {
    api: PortlessRouteDoctorReport
    app: PortlessRouteDoctorReport
    email: PortlessRouteDoctorReport
    error: string | null
    exists: boolean
    studio: PortlessRouteDoctorReport
    validJson: boolean
    web: PortlessRouteDoctorReport
  }
  serviceUrls: {
    api: ServiceUrlDoctorReport
    app: ServiceUrlDoctorReport
    email: ServiceUrlDoctorReport
    studio: ServiceUrlDoctorReport
    web: ServiceUrlDoctorReport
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

export type PostgresChecker = (databaseUrl: string) => Promise<PostgresConnectionReport>

export type MigrationsChecker = (options: {
  databaseUrl: string
  repoRoot: string
}) => Promise<MigrationDoctorReport>

export type PortlessChecker = (context: HarnessContext) => Promise<PortlessDoctorReport>

export type TcpPortChecker = (options: {
  host: string
  port: number
  timeoutMs: number
}) => Promise<TcpPortReport>

export type ToolChecker = (spec: ToolSpec, context: HarnessContext) => ToolDoctorReport

export type ServiceUrlChecker = (options: {
  timeoutMs: number
  url: string
}) => Promise<ServiceUrlDoctorReport>
