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

export class HarnessConfigLoadError extends TaggedError("HarnessConfigLoadError")<{
  cause: unknown
  configPath: string | null
  message: string
}>() {
  constructor(args: { cause: unknown; configPath: string | null }) {
    super({
      ...args,
      message: [
        "Loading harness config failed.",
        ...(args.configPath ? [`Config: ${args.configPath}`] : []),
        formatCause(args.cause),
      ].join("\n"),
    })
  }
}

export class HarnessContextResolveError extends TaggedError("HarnessContextResolveError")<{
  cause: unknown
  message: string
}>() {
  constructor(args: { cause: unknown }) {
    super({
      ...args,
      message: `Resolving harness context failed: ${formatCause(args.cause)}`,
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

export class HarnessRuntimeEnvMissingError extends TaggedError("HarnessRuntimeEnvMissingError")<{
  filePath: string
  message: string
}>() {
  constructor(args: { filePath: string }) {
    super({
      ...args,
      message: [
        "Harness runtime env is missing.",
        `Expected: ${args.filePath}`,
        "Run `pnpm runtime:setup` before local runtime commands.",
      ].join("\n"),
    })
  }
}

export class HarnessRuntimeEnvIncompleteError extends TaggedError(
  "HarnessRuntimeEnvIncompleteError"
)<{
  filePath: string
  message: string
  missingKeys: string[]
}>() {
  constructor(args: { filePath: string; missingKeys: string[] }) {
    super({
      ...args,
      message: [
        "Harness runtime env is incomplete.",
        `Resolved env: ${args.filePath}`,
        `Missing: ${args.missingKeys.join(", ")}`,
        "Run `pnpm runtime:setup` to regenerate the per-worktree runtime files.",
      ].join("\n"),
    })
  }
}

export class HarnessRuntimeEnvInvalidError extends TaggedError("HarnessRuntimeEnvInvalidError")<{
  cause: unknown
  message: string
}>() {
  constructor(args: { cause: unknown }) {
    super({
      ...args,
      message: formatCause(args.cause),
    })
  }
}

export class HarnessDoctorCheckError extends TaggedError("HarnessDoctorCheckError")<{
  cause: unknown
  check: string
  message: string
}>() {
  constructor(args: { cause: unknown; check: string }) {
    super({
      ...args,
      message: `Harness doctor check failed (${args.check}): ${formatCause(args.cause)}`,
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

export type HarnessConfigError = HarnessConfigLoadError

export type HarnessSetupError = HarnessFileSystemError

export type HarnessRuntimeEnvError =
  | HarnessFileSystemError
  | HarnessRuntimeEnvIncompleteError
  | HarnessRuntimeEnvInvalidError
  | HarnessRuntimeEnvMissingError

export type HarnessDoctorError = HarnessDoctorCheckError

export type PostgresMcpError =
  | HarnessChildProcessError
  | PostgresMcpDatabaseUrlInvalidError
  | PostgresMcpDatabaseUrlMissingError
  | PostgresMcpRemoteDatabaseUrlError

export type CleanupDevProcessesError = HarnessProcessKillError

export type HarnessCliError =
  | CleanupDevProcessesError
  | HarnessContextResolveError
  | CodexSetupError
  | HarnessDoctorError
  | HarnessCommandError
  | HarnessRuntimeEnvError
  | HarnessSetupError
  | HarnessUsageError
  | PostgresMcpError
