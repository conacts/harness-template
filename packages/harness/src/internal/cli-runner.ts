import { spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { shouldUseHarnessRuntimeEnv } from "@repo/deployment/vercel"
import { Result, type Result as ResultType } from "better-result"

import { setupCodexConfigResult } from "../codex-setup.js"
import { resolveHarnessContext, type HarnessContext } from "../context.js"
import { cleanupHarnessDevProcessesResult } from "../dev-cleanup.js"
import { createDoctorReport } from "../doctor.js"
import { type EnvRecord } from "../env.js"
import {
  HarnessChildProcessError,
  HarnessCommandError,
  HarnessUsageError,
  type HarnessCliError,
} from "../errors.js"
import { buildPostgresMcpCommandResult, runMcpCommandResult } from "../mcp.js"
import { readHarnessRuntimeEnv } from "../runtime-env.js"
import { writeHarnessRuntimeFilesResult } from "../setup.js"

type Writable = {
  write(chunk: string): unknown
}

export type HarnessCliOptions = {
  argv: readonly string[]
  cwd: string
  env: NodeJS.ProcessEnv
  stdout: Writable
}

export type HarnessCliRunResult = {
  exitCode: number
}

export type HarnessCliResult = ResultType<HarnessCliRunResult, HarnessCliError>

export function usage(): string {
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

export async function runHarnessCli(options: HarnessCliOptions): Promise<HarnessCliResult> {
  const command = options.argv[0]

  if (!command || command === "--help" || command === "-h") {
    options.stdout.write(usage())
    return ok()
  }

  switch (command) {
    case "cleanup-dev":
      return runCleanupDev(options)
    case "codex":
      return runCodex(options)
    case "doctor":
      return runDoctor(options)
    case "exec":
      return runExec(options)
    case "mcp":
      return runMcp(options)
    case "setup":
      return runSetup(options)
    default:
      return usageError(usage())
  }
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

function ok(exitCode = 0): HarnessCliResult {
  return Result.ok({ exitCode })
}

function cliError(error: HarnessCliError): HarnessCliResult {
  return Result.err(error)
}

function usageError(output: string): HarnessCliResult {
  return Result.err(
    new HarnessUsageError({
      exitCode: 1,
      message: output.trim(),
      output,
    })
  )
}

async function runSetup(options: HarnessCliOptions): Promise<HarnessCliResult> {
  const context = await resolveContext("setup", options)

  if (Result.isError(context)) {
    return cliError(context.error)
  }

  const result = writeHarnessRuntimeFilesResult(context.value)

  if (Result.isError(result)) {
    return cliError(result.error)
  }

  options.stdout.write(
    [
      `Prepared harness workspace: ${result.value.workspace.slug}`,
      `API URL: ${result.value.workspace.apiUrl}`,
      `API direct URL: ${result.value.workspace.apiDirectUrl}`,
      `App URL: ${result.value.workspace.appUrl}`,
      `App direct URL: ${result.value.workspace.appDirectUrl}`,
      `Email URL: ${result.value.workspace.emailUrl}`,
      `Email direct URL: ${result.value.workspace.emailDirectUrl}`,
      `Studio URL: ${result.value.workspace.studioUrl}`,
      `Studio direct URL: ${result.value.workspace.studioDirectUrl}`,
      `Database: ${result.value.workspace.databaseName}`,
      `Resolved env: ${result.value.paths.resolvedEnv}`,
      `Workspace manifest: ${result.value.paths.workspaceJson}`,
      `Browser profile: ${result.value.paths.browserProfile}`,
      ...(result.value.ignoredLocalEnvKeys.length > 0
        ? [
            `Ignored root .env.local keys: ${result.value.ignoredLocalEnvKeys.join(", ")}`,
            "Only harness bootstrap keys are loaded from root .env.local.",
          ]
        : []),
    ].join("\n") + "\n"
  )

  return ok()
}

async function runDoctor(options: HarnessCliOptions): Promise<HarnessCliResult> {
  const context = await resolveContext("doctor", options)

  if (Result.isError(context)) {
    return cliError(context.error)
  }

  const report = await Result.tryPromise({
    try: () => createDoctorReport(context.value),
    catch: (cause) => new HarnessCommandError({ cause, command: "doctor" }),
  })

  if (Result.isError(report)) {
    return cliError(report.error)
  }

  options.stdout.write(`${JSON.stringify(report.value, null, 2)}\n`)

  return ok(report.value.ok ? 0 : 1)
}

async function runCleanupDev(options: HarnessCliOptions): Promise<HarnessCliResult> {
  const context = await resolveContext("cleanup-dev", options)

  if (Result.isError(context)) {
    return cliError(context.error)
  }

  const result = cleanupHarnessDevProcessesResult(context.value)

  if (Result.isError(result)) {
    return cliError(result.error)
  }

  if (result.value.killed.length === 0) {
    options.stdout.write("No harness dev service processes found.\n")
    return ok()
  }

  options.stdout.write(
    [
      `Stopped ${result.value.killed.length} harness dev service process(es):`,
      ...result.value.killed.map((processMatch) => `- ${processMatch.pid}`),
    ].join("\n") + "\n"
  )

  return ok()
}

async function runCodex(options: HarnessCliOptions): Promise<HarnessCliResult> {
  const subcommand = options.argv[1]

  if (subcommand !== "setup") {
    return usageError("Usage: pnpm harness codex setup [--force]\n")
  }

  const context = await resolveContext("codex setup", options)

  if (Result.isError(context)) {
    return cliError(context.error)
  }

  const result = setupCodexConfigResult({
    force: options.argv.includes("--force"),
    repoRoot: context.value.repoRoot,
  })

  if (Result.isError(result)) {
    return cliError(result.error)
  }

  options.stdout.write(
    result.value.created
      ? `Prepared local Codex config: ${result.value.targetPath}\n`
      : [
          `Local Codex config already exists: ${result.value.targetPath}`,
          "Use `pnpm codex:setup -- --force` to overwrite it from the tracked example.",
        ].join("\n") + "\n"
  )

  return ok()
}

async function runMcp(options: HarnessCliOptions): Promise<HarnessCliResult> {
  const subcommand = options.argv[1]

  if (subcommand !== "postgres") {
    return usageError("Usage: pnpm harness mcp postgres\n")
  }

  const context = await resolveContext("mcp postgres", options)

  if (Result.isError(context)) {
    return cliError(context.error)
  }

  const runtimeEnv = readRuntimeEnv("mcp postgres", context.value)

  if (Result.isError(runtimeEnv)) {
    return cliError(runtimeEnv.error)
  }

  const postgresMcpCommand = buildPostgresMcpCommandResult(runtimeEnv.value)

  if (Result.isError(postgresMcpCommand)) {
    return cliError(postgresMcpCommand.error)
  }

  const processResult = await runMcpCommandResult({
    ...postgresMcpCommand.value,
    cwd: context.value.repoRoot,
  })

  if (Result.isError(processResult)) {
    return cliError(processResult.error)
  }

  return ok(processResult.value.exitCode)
}

async function runExec(options: HarnessCliOptions): Promise<HarnessCliResult> {
  const args = options.argv.slice(1)
  const commandArgs = args[0] === "--" ? args.slice(1) : args

  if (commandArgs.length === 0 || !commandArgs[0]) {
    return usageError("Usage: pnpm harness exec [--] <command>\n")
  }

  const useHarnessRuntime = shouldUseHarnessRuntimeEnv(options.env)
  let childEnv = options.env
  let childCwd = options.cwd

  if (useHarnessRuntime) {
    const context = await resolveContext("exec", options)

    if (Result.isError(context)) {
      return cliError(context.error)
    }

    const runtimeEnv = readRuntimeEnv("exec", context.value)

    if (Result.isError(runtimeEnv)) {
      return cliError(runtimeEnv.error)
    }

    const nodeExtraCaCerts = resolveNodeExtraCaCerts(options.env)

    childEnv = {
      ...options.env,
      ...runtimeEnv.value,
      ...(nodeExtraCaCerts ? { NODE_EXTRA_CA_CERTS: nodeExtraCaCerts } : {}),
    }
    childCwd = context.value.repoRoot
  }

  const binary = commandArgs[0]
  const binaryArgs = commandArgs.slice(1)
  const child = await runInheritedChildProcess({
    args: binaryArgs,
    command: binary,
    cwd: childCwd,
    env: childEnv,
  })

  if (Result.isError(child)) {
    return cliError(child.error)
  }

  return ok(child.value.exitCode)
}

function resolveContext(
  command: string,
  options: HarnessCliOptions
): Promise<ResultType<HarnessContext, HarnessCommandError>> {
  return Result.tryPromise({
    try: () =>
      resolveHarnessContext({
        cwd: options.cwd,
        env: options.env,
      }),
    catch: (cause) => new HarnessCommandError({ cause, command }),
  })
}

function readRuntimeEnv(
  command: string,
  context: HarnessContext
): ResultType<EnvRecord, HarnessCommandError> {
  return Result.try({
    try: () => readHarnessRuntimeEnv(context),
    catch: (cause) => new HarnessCommandError({ cause, command }),
  })
}

function resolveNodeExtraCaCerts(env: NodeJS.ProcessEnv): string | undefined {
  if (env.NODE_EXTRA_CA_CERTS) {
    return env.NODE_EXTRA_CA_CERTS
  }

  const portlessCaPath = path.join(os.homedir(), ".portless", "ca.pem")

  return fs.existsSync(portlessCaPath) ? portlessCaPath : undefined
}

function runInheritedChildProcess(options: {
  args: string[]
  command: string
  cwd: string
  env: NodeJS.ProcessEnv
}): Promise<ResultType<HarnessCliRunResult, HarnessChildProcessError>> {
  return Result.tryPromise({
    try: () =>
      new Promise<HarnessCliRunResult>((resolve, reject) => {
        const child = spawn(options.command, options.args, {
          cwd: options.cwd,
          env: options.env,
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
        command: [options.command, ...options.args].join(" "),
      }),
  })
}
