import os from "node:os"
import path from "node:path"

import { shouldUseHarnessRuntimeEnv } from "@repo/deployment/vercel"
import { Effect, Ref } from "effect"
import { Argument, CliError, Command, Flag } from "effect/unstable/cli"

import { setupCodexLocalEnvEffect, startCodexEffect } from "../codex.js"
import { resolveHarnessContextEffect } from "../context.js"
import { setupHarnessDatabaseEffect } from "../database.js"
import { cleanupHarnessDevProcessesEffect } from "../dev-cleanup.js"
import { createDoctorReportEffect } from "../doctor.js"
import { redactUrl } from "../env.js"
import { HarnessUsageError, type HarnessCliError } from "../errors.js"
import { buildPostgresMcpCommandEffect, runMcpCommandEffect } from "../mcp.js"
import { HarnessFileSystem, HarnessProcess, provideHarnessPlatform } from "../platform.js"
import { readHarnessRuntimeEnvEffect } from "../runtime-env.js"
import { writeHarnessRuntimeFilesEffect } from "../setup.js"
import { BufferedCliError, runBufferedCliCommandEffect } from "./effect-cli-runtime.js"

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

type SetExitCode = (exitCode: number) => Effect.Effect<void>

export const runHarnessCliEffect = Effect.fn("harness.cli.run")(function* (
  options: HarnessCliOptions
) {
  if (isExecPassthroughRequest(options.argv)) {
    return yield* runExecEffect(options)
  }

  if (isCodexStartPassthroughRequest(options.argv)) {
    return yield* runCodexStartPassthroughEffect(options)
  }

  const exitCodeRef = yield* Ref.make(0)
  const command = makeHarnessCommand(options, (exitCode) => Ref.set(exitCodeRef, exitCode))

  yield* runEffectCliCommandEffect(options, command)

  return ok(yield* Ref.get(exitCodeRef))
})

export function formatHarnessCliError(error: HarnessCliError): string {
  if (error instanceof HarnessUsageError) {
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

export function mergeHarnessExecEnv(options: {
  readonly nodeExtraCaCerts?: string
  readonly runtimeEnv: Record<string, string>
  readonly shellEnv: NodeJS.ProcessEnv
}): NodeJS.ProcessEnv {
  return {
    ...options.runtimeEnv,
    ...options.shellEnv,
    ...(options.nodeExtraCaCerts ? { NODE_EXTRA_CA_CERTS: options.nodeExtraCaCerts } : {}),
  }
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

function makeHarnessCommand(options: HarnessCliOptions, setExitCode: SetExitCode) {
  const toHandler = (effect: Effect.Effect<HarnessCliRunResult, HarnessCliError>) =>
    Effect.flatMap(effect, (result) => setExitCode(result.exitCode))

  const setup = Command.make("setup", {}, () => toHandler(runSetupEffect(options))).pipe(
    Command.withDescription("Derive and write current worktree runtime files")
  )

  const doctor = Command.make("doctor", {}, () => toHandler(runDoctorEffect(options))).pipe(
    Command.withDescription("Print a redacted JSON harness readiness report")
  )

  const dbSetup = Command.make("setup", {}, () => toHandler(runDbSetupEffect(options))).pipe(
    Command.withDescription("Create the current worktree Postgres database if missing")
  )

  const db = Command.make("db").pipe(
    Command.withDescription("Manage current worktree database resources"),
    Command.withSubcommands([dbSetup])
  )

  const cleanupDev = Command.make("cleanup-dev", {}, () =>
    toHandler(runCleanupDevEffect(options))
  ).pipe(Command.withDescription("Stop current worktree portless dev service processes"))

  const codexSetup = Command.make(
    "setup",
    {
      force: Flag.boolean("force").pipe(
        Flag.withDescription("Overwrite an existing local Codex env file")
      ),
    },
    (config) => toHandler(runCodexSetupEffect(options, { force: config.force }))
  ).pipe(Command.withDescription("Copy .codex/.env.example to .codex/.env.local"))

  const codexStart = Command.make("start", {}, () =>
    toHandler(runCodexStartEffect(options, []))
  ).pipe(Command.withDescription("Start Codex with .codex/.env.local loaded"))

  const codex = Command.make("codex").pipe(
    Command.withDescription("Manage repo-scoped Codex setup"),
    Command.withSubcommands([codexSetup, codexStart])
  )

  const mcpPostgres = Command.make("postgres", {}, () =>
    toHandler(runMcpPostgresEffect(options))
  ).pipe(Command.withDescription("Start the local-read-only Postgres MCP server"))

  const mcp = Command.make("mcp").pipe(
    Command.withDescription("Run harness-managed MCP servers"),
    Command.withSubcommands([mcpPostgres])
  )

  const demoDataRun = Command.make(
    "run",
    {
      scenario: Argument.string("scenario").pipe(
        Argument.withDescription("Demo scenario to create")
      ),
      runKey: Argument.string("run-key").pipe(
        Argument.withDescription("Stable local run key used as the manifest id")
      ),
    },
    (config) =>
      toHandler(
        runDemoDataSeedCliEffect(options, {
          runKey: config.runKey,
          scenarioName: config.scenario,
        })
      )
  ).pipe(
    Command.withDescription("Run a local/development demo-data scenario by run key"),
    Command.withExamples([
      {
        command: "pnpm harness demo-data run artifact-workflow local-demo",
        description: "Create or return the local-demo artifact-workflow manifest",
      },
    ])
  )

  const demoDataCleanup = Command.make(
    "cleanup",
    {
      runKey: Argument.string("run-key").pipe(
        Argument.withDescription("Stable local run key or manifest id to clean up")
      ),
    },
    (config) => toHandler(cleanupDemoDataSeedCliEffect(options, config.runKey))
  ).pipe(
    Command.withDescription("Clean up a local/development demo-data run manifest"),
    Command.withExamples([
      {
        command: "pnpm harness demo-data cleanup local-demo",
        description: "Remove the local-demo manifest and print cleanup hints",
      },
    ])
  )

  const demoData = Command.make("demo-data").pipe(
    Command.withAlias("seed"),
    Command.withDescription("Run local/development demo-data seed scenarios"),
    Command.withSubcommands([demoDataRun, demoDataCleanup])
  )

  const exec = Command.make(
    "exec",
    {
      command: Argument.string("command").pipe(
        Argument.withDescription("Command and arguments to execute"),
        Argument.variadic({ min: 1 })
      ),
    },
    (config) => toHandler(runExecCommandEffect(options, config.command))
  ).pipe(
    Command.withDescription("Run a command with the resolved worktree runtime env"),
    Command.withExamples([
      {
        command: "pnpm harness exec -- pnpm --filter web dev:next",
        description: "Use -- before child commands that contain flags",
      },
    ])
  )

  return Command.make("harness").pipe(
    Command.withDescription("Manage harness worktree runtime state"),
    Command.withSubcommands([setup, doctor, db, cleanupDev, codex, mcp, demoData, exec]),
    Command.withExamples([
      {
        command: "pnpm harness setup",
        description: "Prepare current worktree runtime files",
      },
      {
        command: "pnpm harness doctor",
        description: "Print machine-readable harness diagnostics",
      },
    ])
  )
}

const runEffectCliCommandEffect = Effect.fn("harness.cli.effect.run")(function* (
  options: HarnessCliOptions,
  command: ReturnType<typeof makeHarnessCommand>
) {
  const bufferedOutput = yield* runBufferedCliCommandEffect({
    argv: options.argv,
    command,
    version: "0.0.0",
  }).pipe(
    Effect.catchIf(
      (error): error is BufferedCliError => error instanceof BufferedCliError,
      (error) => {
        return usageError(error.output.length > 0 ? error.output : `${error.message}\n`)
      }
    ),
    Effect.catchIf(CliError.isCliError, (error) => {
      return usageError(`${error.message}\n`)
    })
  )

  if (bufferedOutput.length > 0) {
    yield* writeStdout(options, bufferedOutput)
  }
})

function isExecPassthroughRequest(argv: readonly string[]): boolean {
  return argv[0] === "exec" && argv[1] !== undefined && argv[1] !== "--help" && argv[1] !== "-h"
}

function isCodexStartPassthroughRequest(argv: readonly string[]): boolean {
  return argv[0] === "codex" && argv[1] === "start" && argv[2] !== "--help" && argv[2] !== "-h"
}

const runSetupEffect = Effect.fn("harness.cli.setup")(function* (options: HarnessCliOptions) {
  const context = yield* resolveContextEffect({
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
      ...result.warnings.map((warning) => `Warning: ${warning}`),
    ].join("\n") + "\n"
  )

  return ok()
})

const runDoctorEffect = Effect.fn("harness.cli.doctor")(function* (options: HarnessCliOptions) {
  const context = yield* resolveContextEffect({
    options,
  })
  const report = yield* createDoctorReportEffect(context)

  yield* writeStdout(options, `${JSON.stringify(report, null, 2)}\n`)

  return ok(report.ok ? 0 : 1)
})

const runDbSetupEffect = Effect.fn("harness.cli.db.setup")(function* (options: HarnessCliOptions) {
  const context = yield* resolveContextEffect({
    options,
  })
  const result = yield* provideHarnessPlatform(setupHarnessDatabaseEffect(context))

  yield* writeStdout(
    options,
    [
      result.created ? "Created worktree database." : "Worktree database already exists.",
      `Database: ${result.databaseName}`,
      `URL: ${redactUrl(result.databaseUrl)}`,
    ].join("\n") + "\n"
  )

  return ok()
})

const runCleanupDevEffect = Effect.fn("harness.cli.cleanupDev")(function* (
  options: HarnessCliOptions
) {
  const context = yield* resolveContextEffect({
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

const runCodexSetupEffect = Effect.fn("harness.cli.codex.setup")(function* (
  options: HarnessCliOptions,
  config: { readonly force: boolean }
) {
  const context = yield* resolveContextEffect({
    options,
  })
  const result = yield* setupCodexLocalEnvEffect({
    force: config.force,
    repoRoot: context.repoRoot,
  })

  yield* writeStdout(
    options,
    result.created
      ? `Prepared local Codex env: ${result.envPath}\n`
      : [
          `Local Codex env already exists: ${result.envPath}`,
          "Use `pnpm codex:setup -- --force` to overwrite it from `.codex/.env.example`.",
        ].join("\n") + "\n"
  )

  return ok()
})

const runCodexStartEffect = Effect.fn("harness.cli.codex.start")(function* (
  options: HarnessCliOptions,
  args: readonly string[]
) {
  const context = yield* resolveContextEffect({
    options,
  })
  const result = yield* startCodexEffect({
    args,
    env: options.env,
    repoRoot: context.repoRoot,
  })

  return ok(result.exitCode)
})

const runCodexStartPassthroughEffect = Effect.fn("harness.cli.codex.start.raw")(function* (
  options: HarnessCliOptions
) {
  const args = options.argv.slice(2)
  const codexArgs = args[0] === "--" ? args.slice(1) : args

  return yield* runCodexStartEffect(options, codexArgs)
})

const runMcpPostgresEffect = Effect.fn("harness.cli.mcp.postgres")(function* (
  options: HarnessCliOptions
) {
  const context = yield* resolveContextEffect({
    options,
  })
  const runtimeEnv = yield* readRuntimeEnvEffect({
    context,
  })
  const postgresMcpCommand = yield* buildPostgresMcpCommandEffect(runtimeEnv)
  const processResult = yield* runMcpCommandEffect({
    ...postgresMcpCommand,
    cwd: context.repoRoot,
  })

  return ok(processResult.exitCode)
})

const runDemoDataSeedCliEffect = Effect.fn("harness.cli.demoData.run")(function* (
  options: HarnessCliOptions,
  input: {
    readonly runKey: string
    readonly scenarioName: string
  }
) {
  const context = yield* resolveContextEffect({
    options,
  })

  const output = yield* runDemoDataSeedPackageCommandEffect({
    args: ["run", input.scenarioName, input.runKey, "--state-dir", context.paths.stateDir],
    cwd: context.repoRoot,
    env: options.env,
  })

  yield* writeStdout(options, output)

  return ok()
})

const cleanupDemoDataSeedCliEffect = Effect.fn("harness.cli.demoData.cleanup")(function* (
  options: HarnessCliOptions,
  runKey: string
) {
  const context = yield* resolveContextEffect({
    options,
  })

  const output = yield* runDemoDataSeedPackageCommandEffect({
    args: ["cleanup", runKey, "--state-dir", context.paths.stateDir],
    cwd: context.repoRoot,
    env: options.env,
  })

  yield* writeStdout(options, output)

  return ok()
})

const runDemoDataSeedPackageCommandEffect = Effect.fn("harness.cli.demoData.package")(
  function* (input: {
    readonly args: readonly string[]
    readonly cwd: string
    readonly env: NodeJS.ProcessEnv
  }) {
    return yield* provideHarnessPlatform(
      Effect.gen(function* () {
        const process = yield* HarnessProcess

        return yield* process.execFileText({
          args: ["--silent", "--filter", "@repo/demo-data", "seed", "--", ...input.args],
          command: "pnpm",
          cwd: input.cwd,
          env: input.env,
        })
      })
    )
  }
)

const runExecEffect = Effect.fn("harness.cli.exec.raw")(function* (options: HarnessCliOptions) {
  const args = options.argv.slice(1)
  const commandArgs = args[0] === "--" ? args.slice(1) : args

  return yield* runExecCommandEffect(options, commandArgs)
})

const runExecCommandEffect = Effect.fn("harness.cli.exec")(function* (
  options: HarnessCliOptions,
  commandArgs: readonly string[]
) {
  if (commandArgs.length === 0 || !commandArgs[0]) {
    return yield* usageError("Usage: pnpm harness exec [--] <command>\n")
  }

  const useHarnessRuntime = shouldUseHarnessRuntimeEnv(options.env)
  let childEnv = options.env
  let childCwd = options.cwd

  if (useHarnessRuntime) {
    const context = yield* resolveContextEffect({
      options,
    })
    const runtimeEnv = yield* readRuntimeEnvEffect({
      context,
    })
    const nodeExtraCaCerts = yield* resolveNodeExtraCaCertsEffect(options.env)

    childEnv = mergeHarnessExecEnv({
      nodeExtraCaCerts,
      runtimeEnv,
      shellEnv: options.env,
    })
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
  options,
}: {
  options: HarnessCliOptions
}) {
  return yield* resolveHarnessContextEffect({
    cwd: options.cwd,
    env: options.env,
  })
})

const readRuntimeEnvEffect = Effect.fn("harness.cli.readRuntimeEnv")(function* ({
  context,
}: {
  context: {
    paths: {
      resolvedEnv: string
    }
  }
}) {
  return yield* readHarnessRuntimeEnvEffect(context)
})

function resolveNodeExtraCaCertsEffect(env: NodeJS.ProcessEnv): Effect.Effect<string | undefined> {
  return provideHarnessPlatform(
    Effect.gen(function* () {
      const fs = yield* HarnessFileSystem

      if (env.NODE_EXTRA_CA_CERTS) {
        return env.NODE_EXTRA_CA_CERTS
      }

      const portlessCaPath = path.join(os.homedir(), ".portless", "ca.pem")
      const portlessCaExists = yield* fs.exists(portlessCaPath)

      return portlessCaExists ? portlessCaPath : undefined
    })
  )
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
    return yield* provideHarnessPlatform(
      Effect.gen(function* () {
        const process = yield* HarnessProcess

        return yield* process.spawnInherited({
          args,
          command,
          cwd,
          env,
        })
      })
    )
  }
)
