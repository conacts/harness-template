import fs from "node:fs"
import path from "node:path"

import { parseEnvFile } from "./env.js"
import { isLocalPostgresHost } from "./postgres-url.js"

export type AssertCurrentWorktreeDatabaseTargetOptions = {
  appUrl?: string
  cwd?: string
  databaseUrl: string
  harnessWorkspace?: string
}

type LocalDatabaseTarget = {
  readonly databaseName: string
  readonly hostname: string
  readonly port: string
}

export function assertCurrentWorktreeDatabaseTarget(
  options: AssertCurrentWorktreeDatabaseTargetOptions
): void {
  const resolvedEnvPath = findResolvedHarnessEnvPath(options.cwd ?? process.cwd())

  if (resolvedEnvPath === null || resolvedEnvPath.length === 0) {
    throwCurrentWorktreeDatabaseTargetMismatch()
  }

  let activeTarget: LocalDatabaseTarget
  let resolvedTarget: LocalDatabaseTarget
  let activeAppUrl: string | undefined
  let resolvedAppUrl: string | undefined
  let resolvedHarnessDatabaseName: string | undefined
  let resolvedHarnessWorkspace: string | undefined

  try {
    const resolvedEnv = parseEnvFile(fs.readFileSync(resolvedEnvPath, "utf8"))
    const resolvedDatabaseUrl = resolvedEnv.DATABASE_URL
    resolvedHarnessDatabaseName = resolvedEnv.HARNESS_DATABASE_NAME
    resolvedHarnessWorkspace = resolvedEnv.HARNESS_WORKSPACE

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

    if (options.appUrl !== undefined) {
      const resolvedHarnessAppUrl = resolvedEnv.HARNESS_APP_URL

      if (resolvedHarnessAppUrl === undefined || resolvedHarnessAppUrl.length === 0) {
        throw new Error("Current worktree app target is unavailable.")
      }

      activeAppUrl = readCanonicalAppUrl(options.appUrl)
      resolvedAppUrl = readCanonicalAppUrl(resolvedHarnessAppUrl)
    }
  } catch {
    throwCurrentWorktreeDatabaseTargetMismatch()
  }

  if (
    resolvedHarnessDatabaseName !== resolvedTarget.databaseName ||
    activeAppUrl !== resolvedAppUrl ||
    (options.harnessWorkspace !== undefined &&
      (resolvedHarnessWorkspace === undefined ||
        resolvedHarnessWorkspace.length === 0 ||
        options.harnessWorkspace !== resolvedHarnessWorkspace)) ||
    activeTarget.databaseName !== resolvedTarget.databaseName ||
    activeTarget.hostname !== resolvedTarget.hostname ||
    activeTarget.port !== resolvedTarget.port
  ) {
    throwCurrentWorktreeDatabaseTargetMismatch()
  }
}

function readCanonicalAppUrl(appUrl: string): string {
  const url = new URL(appUrl)

  if (
    (url.protocol !== "http:" && url.protocol !== "https:") ||
    url.username.length > 0 ||
    url.password.length > 0
  ) {
    throw new Error("Expected an HTTP(S) app target without credentials.")
  }

  return url.toString()
}

export function findResolvedHarnessEnvPath(start = process.cwd()): string | null {
  const worktreeRoot = findCurrentGitWorktreeRoot(start)

  if (worktreeRoot === null) {
    return null
  }

  const candidate = path.join(worktreeRoot, ".harness", "local", "resolved.env")

  return fs.existsSync(candidate) ? candidate : null
}

function findCurrentGitWorktreeRoot(start: string): string | null {
  let current: string

  try {
    current = fs.realpathSync(path.resolve(start))
  } catch {
    return null
  }

  for (;;) {
    if (fs.existsSync(path.join(current, ".git"))) {
      return current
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

function throwCurrentWorktreeDatabaseTargetMismatch(): never {
  throw new Error(
    "Database target does not match the harness-selected current worktree. Run `pnpm runtime:setup` and `pnpm db:setup`."
  )
}
