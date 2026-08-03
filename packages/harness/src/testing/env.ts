import fs from "node:fs"

import {
  assertCurrentWorktreeDatabaseTarget,
  findResolvedHarnessEnvPath,
} from "../current-worktree-database.js"
import { parseEnvFile } from "../env.js"

export { findResolvedHarnessEnvPath } from "../current-worktree-database.js"

export type LoadResolvedHarnessEnvOptions = {
  cwd?: string
  env?: NodeJS.ProcessEnv
}

export type AssertCurrentWorktreeTestDatabaseTargetOptions = {
  cwd?: string
  databaseUrl: string
  harnessWorkspace?: string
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
  try {
    assertCurrentWorktreeDatabaseTarget(options)
  } catch {
    throwCurrentWorktreeTestDatabaseTargetMismatch()
  }
}

function throwCurrentWorktreeTestDatabaseTargetMismatch(): never {
  throw new Error(
    "DB-backed tests require the harness-selected current-worktree database. Run `pnpm db:setup` before DB-backed tests."
  )
}
