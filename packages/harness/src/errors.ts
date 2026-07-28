import { Data } from "effect"

function formatCause(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

export class HarnessUsageError extends Data.TaggedError("HarnessUsageError")<{
  readonly exitCode: number
  readonly message: string
  readonly output: string
}> {}

export class HarnessCommandError extends Data.TaggedError("HarnessCommandError")<{
  readonly cause: unknown
  readonly command: string
  readonly exitCode: number
  readonly message: string
}> {
  constructor(args: { readonly cause: unknown; readonly command: string }) {
    super({
      ...args,
      exitCode: 1,
      message: formatCause(args.cause),
    })
  }
}

export class HarnessChildProcessError extends Data.TaggedError("HarnessChildProcessError")<{
  readonly cause: unknown
  readonly command: string
  readonly message: string
}> {
  constructor(args: { readonly cause: unknown; readonly command: string }) {
    super({
      ...args,
      message: formatCause(args.cause),
    })
  }
}

export class HarnessPortlessRegistrationError extends Data.TaggedError(
  "HarnessPortlessRegistrationError"
)<{
  readonly cause: unknown
  readonly message: string
  readonly operation: string
}> {
  constructor(args: { readonly cause: unknown; readonly operation: string }) {
    super({
      ...args,
      message: `${args.operation} failed: ${formatCause(args.cause)}`,
    })
  }
}

export class HarnessFileSystemError extends Data.TaggedError("HarnessFileSystemError")<{
  readonly cause: unknown
  readonly message: string
  readonly operation: string
}> {
  constructor(args: { readonly cause: unknown; readonly operation: string }) {
    super({
      ...args,
      message: `${args.operation} failed: ${formatCause(args.cause)}`,
    })
  }
}

export class HarnessConfigLoadError extends Data.TaggedError("HarnessConfigLoadError")<{
  readonly cause: unknown
  readonly configPath: string | null
  readonly message: string
}> {
  constructor(args: { readonly cause: unknown; readonly configPath: string | null }) {
    super({
      ...args,
      message: [
        "Loading harness config failed.",
        ...(args.configPath !== null && args.configPath.length > 0
          ? [`Config: ${args.configPath}`]
          : []),
        formatCause(args.cause),
      ].join("\n"),
    })
  }
}

export class HarnessContextResolveError extends Data.TaggedError("HarnessContextResolveError")<{
  readonly cause: unknown
  readonly message: string
}> {
  constructor(args: { readonly cause: unknown }) {
    super({
      ...args,
      message: `Resolving harness context failed: ${formatCause(args.cause)}`,
    })
  }
}

export class ProjectRenameError extends Data.TaggedError("ProjectRenameError")<{
  readonly cause?: unknown
  readonly message: string
  readonly operation: string
}> {}

export class ProjectRenameValidationError extends Data.TaggedError("ProjectRenameValidationError")<{
  readonly input: string
  readonly message: string
}> {}

export class CodexExampleEnvMissingError extends Data.TaggedError("CodexExampleEnvMissingError")<{
  readonly message: string
  readonly sourcePath: string
}> {
  constructor(args: { readonly sourcePath: string }) {
    super({
      ...args,
      message: `Codex example env file is missing: ${args.sourcePath}`,
    })
  }
}

export class HarnessRootEnvExampleMissingError extends Data.TaggedError(
  "HarnessRootEnvExampleMissingError"
)<{
  readonly message: string
  readonly sourcePath: string
}> {
  constructor(args: { readonly sourcePath: string }) {
    super({
      ...args,
      message: `Root example env file is missing: ${args.sourcePath}`,
    })
  }
}

export class CodexLocalEnvMissingError extends Data.TaggedError("CodexLocalEnvMissingError")<{
  readonly envPath: string
  readonly message: string
}> {
  constructor(args: { readonly envPath: string }) {
    super({
      ...args,
      message: [
        "Local Codex env file is missing.",
        `Expected: ${args.envPath}`,
        "Run `pnpm codex:setup` before `pnpm codex:start`.",
      ].join("\n"),
    })
  }
}

export class HarnessRuntimeEnvMissingError extends Data.TaggedError(
  "HarnessRuntimeEnvMissingError"
)<{
  readonly filePath: string
  readonly message: string
}> {
  constructor(args: { readonly filePath: string }) {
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

export class HarnessRuntimeEnvIncompleteError extends Data.TaggedError(
  "HarnessRuntimeEnvIncompleteError"
)<{
  readonly filePath: string
  readonly message: string
  readonly missingKeys: readonly string[]
}> {
  constructor(args: { readonly filePath: string; readonly missingKeys: readonly string[] }) {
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

export class HarnessRuntimeEnvInvalidError extends Data.TaggedError(
  "HarnessRuntimeEnvInvalidError"
)<{
  readonly cause: unknown
  readonly message: string
}> {
  constructor(args: { readonly cause: unknown }) {
    super({
      ...args,
      message: formatCause(args.cause),
    })
  }
}

export class HarnessDoctorCheckError extends Data.TaggedError("HarnessDoctorCheckError")<{
  readonly cause: unknown
  readonly check: string
  readonly message: string
}> {
  constructor(args: { readonly cause: unknown; readonly check: string }) {
    super({
      ...args,
      message: `Harness doctor check failed (${args.check}): ${formatCause(args.cause)}`,
    })
  }
}

export class PostgresMcpDatabaseUrlMissingError extends Data.TaggedError(
  "PostgresMcpDatabaseUrlMissingError"
)<{
  readonly message: string
}> {
  constructor() {
    super({
      message: "DATABASE_URL is required to start the Postgres MCP server.",
    })
  }
}

export class PostgresMcpDatabaseUrlInvalidError extends Data.TaggedError(
  "PostgresMcpDatabaseUrlInvalidError"
)<{
  readonly cause?: unknown
  readonly databaseUrl: string
  readonly message: string
}> {}

export class PostgresMcpRemoteDatabaseUrlError extends Data.TaggedError(
  "PostgresMcpRemoteDatabaseUrlError"
)<{
  readonly host: string
  readonly message: string
}> {
  constructor(args: { readonly host: string }) {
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

export class HarnessProcessKillError extends Data.TaggedError("HarnessProcessKillError")<{
  readonly cause: unknown
  readonly message: string
  readonly pid: number
}> {
  constructor(args: { readonly cause: unknown; readonly pid: number }) {
    super({
      ...args,
      message: `Failed to stop process ${args.pid}: ${formatCause(args.cause)}`,
    })
  }
}

export class HarnessPostgresError extends Data.TaggedError("HarnessPostgresError")<{
  readonly cause: unknown
  readonly databaseUrl: string
  readonly message: string
  readonly operation: string
}> {
  constructor(args: {
    readonly cause: unknown
    readonly databaseUrl: string
    readonly operation: string
  }) {
    super({
      ...args,
      message: `Postgres ${args.operation} failed: ${formatCause(args.cause)}`,
    })
  }
}

export class HarnessPostgresRemoteSetupUrlError extends Data.TaggedError(
  "HarnessPostgresRemoteSetupUrlError"
)<{
  readonly host: string
  readonly message: string
}> {
  constructor(args: { readonly host: string }) {
    super({
      ...args,
      message: [
        "Harness database setup is local-only.",
        `Refusing to provision a database on host: ${args.host}`,
        "Use a local Postgres server for per-worktree database provisioning.",
      ].join("\n"),
    })
  }
}

export class HarnessPostgresSetupUrlInvalidError extends Data.TaggedError(
  "HarnessPostgresSetupUrlInvalidError"
)<{
  readonly cause?: unknown
  readonly databaseUrl: string
  readonly message: string
}> {
  constructor(args: { readonly cause?: unknown; readonly databaseUrl: string }) {
    super({
      ...args,
      message: "Harness database setup requires a valid postgres:// or postgresql:// URL.",
    })
  }
}

export class HarnessPostgresSetupConnectionError extends Data.TaggedError(
  "HarnessPostgresSetupConnectionError"
)<{
  readonly cause: unknown
  readonly message: string
  readonly recommendedFix: readonly string[]
  readonly redactedDatabaseUrl: string
}> {
  constructor(args: {
    readonly cause: unknown
    readonly recommendedFix: readonly string[]
    readonly redactedDatabaseUrl: string
  }) {
    const causeMessage = formatCause(args.cause)

    super({
      ...args,
      message: [
        `Postgres is unreachable at ${args.redactedDatabaseUrl}.`,
        ...(causeMessage ? [`Underlying error: ${causeMessage}`] : []),
        "Recommended fix:",
        ...args.recommendedFix.map((fix) => `- ${fix}`),
      ].join("\n"),
    })
  }
}

export type CodexSetupError = CodexExampleEnvMissingError | HarnessFileSystemError

export type HarnessRootEnvSetupError = HarnessFileSystemError | HarnessRootEnvExampleMissingError

export type CodexStartError =
  | CodexLocalEnvMissingError
  | HarnessChildProcessError
  | HarnessFileSystemError

export type HarnessConfigError = HarnessConfigLoadError

export type HarnessDatabaseSetupError =
  | HarnessPostgresError
  | HarnessPostgresSetupConnectionError
  | HarnessPostgresRemoteSetupUrlError
  | HarnessPostgresSetupUrlInvalidError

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
  | HarnessConfigError
  | CodexSetupError
  | CodexStartError
  | HarnessDoctorError
  | HarnessDatabaseSetupError
  | HarnessCommandError
  | HarnessPortlessRegistrationError
  | HarnessRuntimeEnvError
  | HarnessRootEnvSetupError
  | HarnessSetupError
  | HarnessUsageError
  | ProjectRenameError
  | ProjectRenameValidationError
  | PostgresMcpError
