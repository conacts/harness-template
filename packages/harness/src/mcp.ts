import { spawn } from "node:child_process"

import { Result, type Result as ResultType } from "better-result"

import {
  HarnessChildProcessError,
  PostgresMcpDatabaseUrlInvalidError,
  PostgresMcpDatabaseUrlMissingError,
  PostgresMcpRemoteDatabaseUrlError,
  type PostgresMcpError,
} from "./errors.js"

const LOCAL_POSTGRES_HOSTS = new Set([
  "localhost",
  "127.0.0.1",
  "::1",
  "[::1]",
  "host.docker.internal",
])

export type McpCommand = {
  readonly args: readonly string[]
  readonly command: string
  readonly cwd?: string
}

export type McpProcessResult = {
  readonly exitCode: number
}

export type PostgresMcpCommandResult = ResultType<McpCommand, PostgresMcpError>

export type McpProcessRunResult = ResultType<McpProcessResult, HarnessChildProcessError>

export function buildPostgresMcpCommandResult(runtimeEnv: {
  readonly DATABASE_URL?: string
}): PostgresMcpCommandResult {
  const databaseUrl = runtimeEnv.DATABASE_URL

  if (!databaseUrl) {
    return Result.err(new PostgresMcpDatabaseUrlMissingError())
  }

  const localUrl = assertLocalPostgresUrlResult(databaseUrl)

  if (Result.isError(localUrl)) {
    return Result.err(localUrl.error)
  }

  return Result.ok({
    command: "npx",
    args: ["-y", "@modelcontextprotocol/server-postgres", databaseUrl],
  })
}

export function buildPostgresMcpCommand(runtimeEnv: {
  readonly DATABASE_URL?: string
}): McpCommand {
  const result = buildPostgresMcpCommandResult(runtimeEnv)

  if (Result.isError(result)) {
    throw result.error
  }

  return result.value
}

export function assertLocalPostgresUrlResult(
  databaseUrl: string
): ResultType<URL, PostgresMcpError> {
  let url: URL

  try {
    url = new URL(databaseUrl)
  } catch (cause) {
    return Result.err(
      new PostgresMcpDatabaseUrlInvalidError({
        cause,
        databaseUrl,
        message: "Postgres MCP requires DATABASE_URL to be a valid URL.",
      })
    )
  }

  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
    return Result.err(
      new PostgresMcpDatabaseUrlInvalidError({
        databaseUrl,
        message: "Postgres MCP requires a postgres:// or postgresql:// DATABASE_URL.",
      })
    )
  }

  if (!LOCAL_POSTGRES_HOSTS.has(url.hostname)) {
    return Result.err(new PostgresMcpRemoteDatabaseUrlError({ host: url.hostname }))
  }

  return Result.ok(url)
}

export function assertLocalPostgresUrl(databaseUrl: string): void {
  const result = assertLocalPostgresUrlResult(databaseUrl)

  if (Result.isError(result)) {
    throw result.error
  }
}

export async function runMcpCommandResult(command: McpCommand): Promise<McpProcessRunResult> {
  return Result.tryPromise({
    try: () =>
      new Promise<McpProcessResult>((resolve, reject) => {
        const child = spawn(command.command, [...command.args], {
          cwd: command.cwd,
          env: process.env,
          shell: process.platform === "win32",
          stdio: "inherit",
        })

        child.on("error", reject)
        child.on("exit", (code, signal) => {
          if (signal) {
            process.kill(process.pid, signal)
            return
          }

          resolve({
            exitCode: code ?? 1,
          })
        })
      }),
    catch: (cause) =>
      new HarnessChildProcessError({
        cause,
        command: [command.command, ...command.args].join(" "),
      }),
  })
}

export async function runMcpCommand(command: McpCommand): Promise<void> {
  const result = await runMcpCommandResult(command)

  if (Result.isError(result)) {
    throw result.error
  }

  process.exitCode = result.value.exitCode
}
