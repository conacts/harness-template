import { spawn } from "node:child_process"

import { Result, type Result as ResultType } from "better-result"
import { Effect } from "effect"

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

export type PostgresMcpCommandEffect = Effect.Effect<McpCommand, PostgresMcpError>

export type LocalPostgresUrlEffect = Effect.Effect<URL, PostgresMcpError>

export type McpProcessRunEffect = Effect.Effect<McpProcessResult, HarnessChildProcessError>

function runEffectAsResult<A, E>(effect: Effect.Effect<A, E>): ResultType<A, E> {
  return Effect.runSync(
    Effect.match(effect, {
      onFailure: (error): ResultType<A, E> => Result.err(error),
      onSuccess: (value): ResultType<A, E> => Result.ok(value),
    })
  )
}

async function runEffectAsResultAsync<A, E>(
  effect: Effect.Effect<A, E>
): Promise<ResultType<A, E>> {
  return Effect.runPromise(
    Effect.match(effect, {
      onFailure: (error): ResultType<A, E> => Result.err(error),
      onSuccess: (value): ResultType<A, E> => Result.ok(value),
    })
  )
}

export const buildPostgresMcpCommandEffect = Effect.fn("harness.mcp.buildPostgresMcpCommand")(
  function* (runtimeEnv: { readonly DATABASE_URL?: string }) {
    const databaseUrl = runtimeEnv.DATABASE_URL

    if (!databaseUrl) {
      return yield* Effect.fail(new PostgresMcpDatabaseUrlMissingError())
    }

    yield* assertLocalPostgresUrlEffect(databaseUrl)

    return {
      command: "npx",
      args: ["-y", "@modelcontextprotocol/server-postgres", databaseUrl],
    }
  }
)

export function buildPostgresMcpCommand(runtimeEnv: {
  readonly DATABASE_URL?: string
}): PostgresMcpCommandResult {
  return runEffectAsResult(buildPostgresMcpCommandEffect(runtimeEnv))
}

export function buildPostgresMcpCommandOrThrow(runtimeEnv: {
  readonly DATABASE_URL?: string
}): McpCommand {
  return Effect.runSync(buildPostgresMcpCommandEffect(runtimeEnv))
}

export const assertLocalPostgresUrlEffect = Effect.fn("harness.mcp.assertLocalPostgresUrl")(
  function* (databaseUrl: string) {
    const url = yield* Effect.try({
      try: () => new URL(databaseUrl),
      catch: (cause) =>
        new PostgresMcpDatabaseUrlInvalidError({
          cause,
          databaseUrl,
          message: "Postgres MCP requires DATABASE_URL to be a valid URL.",
        }),
    })

    if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
      return yield* Effect.fail(
        new PostgresMcpDatabaseUrlInvalidError({
          databaseUrl,
          message: "Postgres MCP requires a postgres:// or postgresql:// DATABASE_URL.",
        })
      )
    }

    if (!LOCAL_POSTGRES_HOSTS.has(url.hostname)) {
      return yield* Effect.fail(new PostgresMcpRemoteDatabaseUrlError({ host: url.hostname }))
    }

    return url
  }
)

export function assertLocalPostgresUrl(databaseUrl: string): ResultType<URL, PostgresMcpError> {
  return runEffectAsResult(assertLocalPostgresUrlEffect(databaseUrl))
}

export function assertLocalPostgresUrlOrThrow(databaseUrl: string): URL {
  return Effect.runSync(assertLocalPostgresUrlEffect(databaseUrl))
}

export const runMcpCommandEffect = Effect.fn("harness.mcp.runMcpCommand")(function* (
  command: McpCommand
) {
  return yield* Effect.tryPromise({
    try: () => runMcpCommandProcess(command),
    catch: (cause) =>
      new HarnessChildProcessError({
        cause,
        command: [command.command, ...command.args].join(" "),
      }),
  })
})

function runMcpCommandProcess(command: McpCommand): Promise<McpProcessResult> {
  return new Promise<McpProcessResult>((resolve, reject) => {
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
  })
}

export async function runMcpCommand(command: McpCommand): Promise<McpProcessRunResult> {
  return runEffectAsResultAsync(runMcpCommandEffect(command))
}

export async function runMcpCommandOrThrow(command: McpCommand): Promise<void> {
  const result = await Effect.runPromise(runMcpCommandEffect(command))

  process.exitCode = result.exitCode
}
