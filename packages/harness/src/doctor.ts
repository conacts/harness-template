import fs from "node:fs"

import pg from "pg"

import { type HarnessContext } from "./context.js"
import { redactUrl } from "./env.js"

const { Client } = pg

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

type PostgresChecker = (
  databaseUrl: string
) => Promise<PostgresConnectionReport>

export async function createDoctorReport(
  context: HarnessContext,
  options: {
    checkPostgres?: PostgresChecker
  } = {}
): Promise<HarnessDoctorReport> {
  const files = {
    browserProfile: fs.existsSync(context.paths.browserProfile),
    resolvedEnv: fs.existsSync(context.paths.resolvedEnv),
    workspaceEnv: fs.existsSync(context.paths.workspaceEnv),
    workspaceJson: fs.existsSync(context.paths.workspaceJson),
  }
  const urlValid = isPostgresUrl(context.resources.databaseUrl)
  const postgresConnection = await (
    options.checkPostgres ?? checkPostgresConnection
  )(context.resources.databaseUrl)

  return {
    ok:
      Object.values(files).every(Boolean) &&
      urlValid &&
      postgresConnection.reachable,
    config: {
      projectName: context.config.projectName,
      stateDir: context.paths.stateDir,
    },
    files,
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
    workspace: {
      gitBranch: context.workspace.gitBranch ?? null,
      slug: context.workspace.slug,
    },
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
