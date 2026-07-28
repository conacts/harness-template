import fs from "node:fs"
import path from "node:path"

import { parseEnvFile } from "../env.js"
import { isLocalPostgresHost } from "../postgres-url.js"

export type LoadResolvedHarnessEnvOptions = {
  cwd?: string
  env?: NodeJS.ProcessEnv
}

export type AssertCurrentWorktreeTestDatabaseTargetOptions = {
  cwd?: string
  databaseUrl: string
}

type LocalDatabaseTarget = {
  readonly databaseName: string
  readonly hostname: string
  readonly port: string
}

export function loadResolvedHarnessEnv(options: LoadResolvedHarnessEnvOptions = {}): string | null {
  const env = options.env ?? process.env
  const envPath = findResolvedHarnessEnvPath(options.cwd ?? process.cwd())

  if (envPath === null || envPath.length === 0) {
    return null
  }

  for (const [key, value] of Object.entries(parseEnvFile(fs.readFileSync(envPath, "utf8")))) {
    env[key] ??= value
  }

  return envPath
}

export function assertCurrentWorktreeTestDatabaseTarget(
  options: AssertCurrentWorktreeTestDatabaseTargetOptions
): void {
  const resolvedEnvPath = findResolvedHarnessEnvPath(options.cwd ?? process.cwd())

  if (resolvedEnvPath === null || resolvedEnvPath.length === 0) {
    throwCurrentWorktreeTestDatabaseTargetMismatch()
  }

  let activeTarget: LocalDatabaseTarget
  let resolvedTarget: LocalDatabaseTarget
  let resolvedHarnessDatabaseName: string | undefined

  try {
    const resolvedEnv = parseEnvFile(fs.readFileSync(resolvedEnvPath, "utf8"))
    const resolvedDatabaseUrl = resolvedEnv.DATABASE_URL
    resolvedHarnessDatabaseName = resolvedEnv.HARNESS_DATABASE_NAME

    if (
      resolvedDatabaseUrl === undefined ||
      resolvedDatabaseUrl.length === 0 ||
      resolvedHarnessDatabaseName === undefined ||
      resolvedHarnessDatabaseName.length === 0
    ) {
      throw new Error("Current worktree database target is unavailable.")
    }

    activeTarget = readLocalDatabaseTarget(options.databaseUrl)
    resolvedTarget = readLocalDatabaseTarget(resolvedDatabaseUrl)
  } catch {
    throwCurrentWorktreeTestDatabaseTargetMismatch()
  }

  if (
    resolvedHarnessDatabaseName !== resolvedTarget.databaseName ||
    activeTarget.databaseName !== resolvedTarget.databaseName ||
    activeTarget.hostname !== resolvedTarget.hostname ||
    activeTarget.port !== resolvedTarget.port
  ) {
    throwCurrentWorktreeTestDatabaseTargetMismatch()
  }
}

export function findResolvedHarnessEnvPath(start = process.cwd()): string | null {
  let current = path.resolve(start)

  for (;;) {
    const candidate = path.join(current, ".harness", "local", "resolved.env")

    if (fs.existsSync(candidate)) {
      return candidate
    }

    const parent = path.dirname(current)

    if (parent === current) {
      return null
    }

    current = parent
  }
}

function readLocalDatabaseTarget(databaseUrl: string): LocalDatabaseTarget {
  const url = new URL(databaseUrl)

  for (const queryParameter of url.searchParams.keys()) {
    if (queryParameter === "host" || queryParameter === "port") {
      throw new Error("Postgres target overrides are not allowed.")
    }
  }

  const databaseName = decodeURI(url.pathname.slice(1))

  if (
    (url.protocol !== "postgres:" && url.protocol !== "postgresql:") ||
    !isLocalPostgresHost(url.hostname) ||
    !databaseName
  ) {
    throw new Error("Expected a local Postgres database target.")
  }

  return {
    databaseName,
    hostname: url.hostname.toLowerCase(),
    port: url.port || "5432",
  }
}

function throwCurrentWorktreeTestDatabaseTargetMismatch(): never {
  throw new Error(
    "DB-backed tests require the harness-selected current-worktree database. Run `pnpm db:setup` before DB-backed tests."
  )
}
