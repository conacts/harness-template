import { TaggedError } from "better-result"

function formatCause(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

export class HarnessUsageError extends TaggedError("HarnessUsageError")<{
  exitCode: number
  message: string
  output: string
}>() {}

export class HarnessCommandError extends TaggedError("HarnessCommandError")<{
  cause: unknown
  command: string
  exitCode: number
  message: string
}>() {
  constructor(args: { cause: unknown; command: string }) {
    super({
      ...args,
      exitCode: 1,
      message: formatCause(args.cause),
    })
  }
}

export class HarnessChildProcessError extends TaggedError("HarnessChildProcessError")<{
  cause: unknown
  command: string
  message: string
}>() {
  constructor(args: { cause: unknown; command: string }) {
    super({
      ...args,
      message: formatCause(args.cause),
    })
  }
}

export class HarnessFileSystemError extends TaggedError("HarnessFileSystemError")<{
  cause: unknown
  message: string
  operation: string
}>() {
  constructor(args: { cause: unknown; operation: string }) {
    super({
      ...args,
      message: `${args.operation} failed: ${formatCause(args.cause)}`,
    })
  }
}

export class CodexExampleConfigMissingError extends TaggedError("CodexExampleConfigMissingError")<{
  message: string
  sourcePath: string
}>() {
  constructor(args: { sourcePath: string }) {
    super({
      ...args,
      message: `Codex example config is missing: ${args.sourcePath}`,
    })
  }
}

export class PostgresMcpDatabaseUrlMissingError extends TaggedError(
  "PostgresMcpDatabaseUrlMissingError"
)<{
  message: string
}>() {
  constructor() {
    super({
      message: "DATABASE_URL is required to start the Postgres MCP server.",
    })
  }
}

export class PostgresMcpDatabaseUrlInvalidError extends TaggedError(
  "PostgresMcpDatabaseUrlInvalidError"
)<{
  cause?: unknown
  databaseUrl: string
  message: string
}>() {}

export class PostgresMcpRemoteDatabaseUrlError extends TaggedError(
  "PostgresMcpRemoteDatabaseUrlError"
)<{
  host: string
  message: string
}>() {
  constructor(args: { host: string }) {
    super({
      ...args,
      message: [
        "Postgres MCP is local-only.",
        `Refusing to connect to DATABASE_URL host: ${args.host}`,
        "Use the current worktree's local harness database, never a remote database.",
      ].join("\n"),
    })
  }
}

export class HarnessProcessKillError extends TaggedError("HarnessProcessKillError")<{
  cause: unknown
  message: string
  pid: number
}>() {
  constructor(args: { cause: unknown; pid: number }) {
    super({
      ...args,
      message: `Failed to stop process ${args.pid}: ${formatCause(args.cause)}`,
    })
  }
}

export type CodexSetupError = CodexExampleConfigMissingError | HarnessFileSystemError

export type HarnessSetupError = HarnessFileSystemError

export type PostgresMcpError =
  | HarnessChildProcessError
  | PostgresMcpDatabaseUrlInvalidError
  | PostgresMcpDatabaseUrlMissingError
  | PostgresMcpRemoteDatabaseUrlError

export type CleanupDevProcessesError = HarnessProcessKillError

export type HarnessCliError =
  | CleanupDevProcessesError
  | CodexSetupError
  | HarnessCommandError
  | HarnessSetupError
  | HarnessUsageError
  | PostgresMcpError
