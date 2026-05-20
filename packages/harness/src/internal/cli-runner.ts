import { spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { shouldUseHarnessRuntimeEnv } from "@repo/deployment/vercel"
import { type Result as ResultType } from "better-result"
import { Effect } from "effect"

import { setupCodexConfigEffect } from "../codex-setup.js"
import { resolveHarnessContext, type HarnessContext } from "../context.js"
import { cleanupHarnessDevProcessesEffect } from "../dev-cleanup.js"
import { createDoctorReport } from "../doctor.js"
import {
  HarnessChildProcessError,
  HarnessCommandError,
  HarnessUsageError,
  type HarnessCliError,
} from "../errors.js"
import { buildPostgresMcpCommandEffect, runMcpCommandEffect } from "../mcp.js"
import { readHarnessRuntimeEnv } from "../runtime-env.js"
import { writeHarnessRuntimeFilesEffect } from "../setup.js"
import { runPromiseEffectAsResult } from "./effect-result.js"

type Writable = {
  write(chunk: string): unknown
}

export type HarnessCliOptions = {
  argv: readonly string[]
  cwd: string
  env: NodeJS.ProcessEnv
  stdout: Writable
}

type HarnessCliRunResult = {
  exitCode: number
}

export type HarnessCliResult = ResultType<HarnessCliRunResult, HarnessCliError>

function usage(): string {
  return (
    [
      "Usage: pnpm harness <command>",
      "",
      "Commands:",
      "  setup            Derive and write worktree runtime files",
      "  doctor           Print a redacted JSON harness readiness report",
      "  cleanup-dev      Stop current worktree portless dev service processes",
      "  codex setup      Copy .codex.example/config.toml to .codex/config.toml",
      "  mcp postgres     Start the local-read-only Postgres MCP server",
      "  exec [--] <command> Run a command with the resolved worktree runtime env",
    ].join("\n") + "\n"
  )
}

export const runHarnessCliEffect = Effect.fn("harness.cli.run")(function* (
  options: HarnessCliOptions
) {
  const command = options.argv[0]

  if (!command || command === "--help" || command === "-h") {
    yield* writeStdout(options, usage())
    return ok()
  }

  switch (command) {
    case "cleanup-dev":
      return yield* runCleanupDevEffect(options)
    case "codex":
      return yield* runCodexEffect(options)
    case "doctor":
      return yield* runDoctorEffect(options)
    case "exec":
      return yield* runExecEffect(options)
    case "mcp":
      return yield* runMcpEffect(options)
    case "setup":
      return yield* runSetupEffect(options)
    default:
      return yield* usageError(usage())
  }
})

export async function runHarnessCli(options: HarnessCliOptions): Promise<HarnessCliResult> {
  return runPromiseEffectAsResult(runHarnessCliEffect(options))
}

export function formatHarnessCliError(error: HarnessCliError): string {
  if (HarnessUsageError.is(error)) {
    return error.output
  }

  return `${error.message}\n`
}

export function getHarnessCliErrorExitCode(error: HarnessCliError): number {
  return "exitCode" in error && typeof error.exitCode === "number" ? error.exitCode : 1
}

function ok(exitCode = 0): HarnessCliRunResult {
  return { exitCode }
}

function usageError(output: string): Effect.Effect<never, HarnessUsageError> {
  return Effect.fail(
    new HarnessUsageError({
      exitCode: 1,
      message: output.trim(),
      output,
    })
  )
}

function writeStdout(options: HarnessCliOptions, output: string): Effect.Effect<void> {
  return Effect.sync(() => {
    options.stdout.write(output)
  })
}

const runSetupEffect = Effect.fn("harness.cli.setup")(function* (options: HarnessCliOptions) {
  const context = yield* resolveContextEffect({
    command: "setup",
    options,
  })
  const result = yield* writeHarnessRuntimeFilesEffect(context)

  yield* writeStdout(
    options,
    [
      `Prepared harness workspace: ${result.workspace.slug}`,
      `API URL: ${result.workspace.apiUrl}`,
      `API direct URL: ${result.workspace.apiDirectUrl}`,
      `App URL: ${result.workspace.appUrl}`,
      `App direct URL: ${result.workspace.appDirectUrl}`,
      `Email URL: ${result.workspace.emailUrl}`,
      `Email direct URL: ${result.workspace.emailDirectUrl}`,
      `Studio URL: ${result.workspace.studioUrl}`,
      `Studio direct URL: ${result.workspace.studioDirectUrl}`,
      `Database: ${result.workspace.databaseName}`,
      `Resolved env: ${result.paths.resolvedEnv}`,
      `Workspace manifest: ${result.paths.workspaceJson}`,
      `Browser profile: ${result.paths.browserProfile}`,
      ...(result.ignoredLocalEnvKeys.length > 0
        ? [
            `Ignored root .env.local keys: ${result.ignoredLocalEnvKeys.join(", ")}`,
            "Only harness bootstrap keys are loaded from root .env.local.",
          ]
        : []),
    ].join("\n") + "\n"
  )

  return ok()
})

const runDoctorEffect = Effect.fn("harness.cli.doctor")(function* (options: HarnessCliOptions) {
  const context = yield* resolveContextEffect({
    command: "doctor",
    options,
  })
  const report = yield* Effect.tryPromise({
    try: () => createDoctorReport(context),
    catch: (cause) => new HarnessCommandError({ cause, command: "doctor" }),
  })

  yield* writeStdout(options, `${JSON.stringify(report, null, 2)}\n`)

  return ok(report.ok ? 0 : 1)
})

const runCleanupDevEffect = Effect.fn("harness.cli.cleanupDev")(function* (
  options: HarnessCliOptions
) {
  const context = yield* resolveContextEffect({
    command: "cleanup-dev",
    options,
  })
  const result = yield* cleanupHarnessDevProcessesEffect(context)

  if (result.killed.length === 0) {
    yield* writeStdout(options, "No harness dev service processes found.\n")
    return ok()
  }

  yield* writeStdout(
    options,
    [
      `Stopped ${result.killed.length} harness dev service process(es):`,
      ...result.killed.map((processMatch) => `- ${processMatch.pid}`),
    ].join("\n") + "\n"
  )

  return ok()
})

const runCodexEffect = Effect.fn("harness.cli.codex")(function* (options: HarnessCliOptions) {
  const subcommand = options.argv[1]

  if (subcommand !== "setup") {
    return yield* usageError("Usage: pnpm harness codex setup [--force]\n")
  }

  const context = yield* resolveContextEffect({
    command: "codex setup",
    options,
  })
  const result = yield* setupCodexConfigEffect({
    force: options.argv.includes("--force"),
    repoRoot: context.repoRoot,
  })

  yield* writeStdout(
    options,
    result.created
      ? `Prepared local Codex config: ${result.targetPath}\n`
      : [
          `Local Codex config already exists: ${result.targetPath}`,
          "Use `pnpm codex:setup -- --force` to overwrite it from the tracked example.",
        ].join("\n") + "\n"
  )

  return ok()
})

const runMcpEffect = Effect.fn("harness.cli.mcp")(function* (options: HarnessCliOptions) {
  const subcommand = options.argv[1]

  if (subcommand !== "postgres") {
    return yield* usageError("Usage: pnpm harness mcp postgres\n")
  }

  const context = yield* resolveContextEffect({
    command: "mcp postgres",
    options,
  })
  const runtimeEnv = yield* readRuntimeEnvEffect({
    command: "mcp postgres",
    context,
  })
  const postgresMcpCommand = yield* buildPostgresMcpCommandEffect(runtimeEnv)
  const processResult = yield* runMcpCommandEffect({
    ...postgresMcpCommand,
    cwd: context.repoRoot,
  })

  return ok(processResult.exitCode)
})

const runExecEffect = Effect.fn("harness.cli.exec")(function* (options: HarnessCliOptions) {
  const args = options.argv.slice(1)
  const commandArgs = args[0] === "--" ? args.slice(1) : args

  if (commandArgs.length === 0 || !commandArgs[0]) {
    return yield* usageError("Usage: pnpm harness exec [--] <command>\n")
  }

  const useHarnessRuntime = shouldUseHarnessRuntimeEnv(options.env)
  let childEnv = options.env
  let childCwd = options.cwd

  if (useHarnessRuntime) {
    const context = yield* resolveContextEffect({
      command: "exec",
      options,
    })
    const runtimeEnv = yield* readRuntimeEnvEffect({
      command: "exec",
      context,
    })
    const nodeExtraCaCerts = yield* resolveNodeExtraCaCertsEffect(options.env)

    childEnv = {
      ...options.env,
      ...runtimeEnv,
      ...(nodeExtraCaCerts ? { NODE_EXTRA_CA_CERTS: nodeExtraCaCerts } : {}),
    }
    childCwd = context.repoRoot
  }

  const binary = commandArgs[0]
  const binaryArgs = commandArgs.slice(1)
  const child = yield* runInheritedChildProcessEffect({
    args: binaryArgs,
    command: binary,
    cwd: childCwd,
    env: childEnv,
  })

  return ok(child.exitCode)
})

const resolveContextEffect = Effect.fn("harness.cli.resolveContext")(function* ({
  command,
  options,
}: {
  command: string
  options: HarnessCliOptions
}) {
  return yield* Effect.tryPromise({
    try: () =>
      resolveHarnessContext({
        cwd: options.cwd,
        env: options.env,
      }),
    catch: (cause) => new HarnessCommandError({ cause, command }),
  })
})

const readRuntimeEnvEffect = Effect.fn("harness.cli.readRuntimeEnv")(function* ({
  command,
  context,
}: {
  command: string
  context: HarnessContext
}) {
  return yield* Effect.try({
    try: () => readHarnessRuntimeEnv(context),
    catch: (cause) => new HarnessCommandError({ cause, command }),
  })
})

function resolveNodeExtraCaCertsEffect(env: NodeJS.ProcessEnv): Effect.Effect<string | undefined> {
  return Effect.sync(() => {
    if (env.NODE_EXTRA_CA_CERTS) {
      return env.NODE_EXTRA_CA_CERTS
    }

    const portlessCaPath = path.join(os.homedir(), ".portless", "ca.pem")

    return fs.existsSync(portlessCaPath) ? portlessCaPath : undefined
  })
}

const runInheritedChildProcessEffect = Effect.fn("harness.cli.runInheritedChildProcess")(
  function* ({
    args,
    command,
    cwd,
    env,
  }: {
    args: string[]
    command: string
    cwd: string
    env: NodeJS.ProcessEnv
  }) {
    return yield* Effect.tryPromise({
      try: () =>
        new Promise<HarnessCliRunResult>((resolve, reject) => {
          const child = spawn(command, args, {
            cwd,
            env,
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
          command: [command, ...args].join(" "),
        }),
    })
  }
)
