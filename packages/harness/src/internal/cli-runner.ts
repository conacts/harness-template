import path from "node:path"

import { Effect, Ref } from "effect"
import { Argument, CliError, Command, Flag } from "effect/unstable/cli"

import { setupRootLocalEnvEffect } from "../bootstrap-env.js"
import { setupCodexLocalEnvEffect, startCodexEffect } from "../codex.js"
import { loadHarnessConfigEffect } from "../config.js"
import {
  HARNESS_INTERNAL_WORKSPACE_SOURCE_ENV_VAR,
  resolveHarnessContextEffect,
  resolveHarnessRepoRootEffect,
} from "../context.js"
import { setupHarnessDatabaseEffect } from "../database.js"
import { cleanupHarnessDevProcessesEffect } from "../dev-cleanup.js"
import { createDoctorReportEffect } from "../doctor.js"
import { redactUrl } from "../env.js"
import { HarnessUsageError, type HarnessCliError } from "../errors.js"
import { buildPostgresMcpCommandEffect, runMcpCommandEffect } from "../mcp.js"
import { HarnessFileSystem, HarnessProcess, provideHarnessPlatform } from "../platform.js"
import { launchPortlessServiceEffect } from "../portless-registration.js"
import { renameProjectEffect, type ProjectRenameMode } from "../project-rename.js"
import { HARNESS_SERVICE_KEYS, type HarnessServiceKey } from "../resources.js"
import { readHarnessRuntimeEnvEffect } from "../runtime-env.js"
import {
  readCurrentSignoffStatusEffect,
  runSignoffCiEffect,
  setupSignoffEffect,
} from "../signoff.js"
import { writeHarnessRuntimeFilesEffect } from "../setup.js"
import { BufferedCliError, runBufferedCliCommandEffect } from "./effect-cli-runtime.js"
import { makeHarnessResourcesCommand } from "./resource-migration-command.js"

type Writable = {
  write(chunk: string): unknown
}

export type HarnessCliOptions = {
  argv: readonly string[]
  cwd: string
  env: NodeJS.ProcessEnv
  resourceRegistryPath?: string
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

  if (isPortlessServicePassthroughRequest(options.argv)) {
    return yield* runPortlessServicePassthroughEffect(options)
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
  readonly workspaceSource: "explicit" | "implicit"
}): NodeJS.ProcessEnv {
  return {
    ...options.runtimeEnv,
    ...options.shellEnv,
    [HARNESS_INTERNAL_WORKSPACE_SOURCE_ENV_VAR]: options.workspaceSource,
    PORTLESS_HTTPS: options.runtimeEnv.PORTLESS_HTTPS,
    PORTLESS_STATE_DIR: options.runtimeEnv.PORTLESS_STATE_DIR,
    HARNESS_PORTLESS_PROXY_PORT: options.runtimeEnv.HARNESS_PORTLESS_PROXY_PORT,
    ...(options.nodeExtraCaCerts !== undefined && options.nodeExtraCaCerts.length > 0
      ? { NODE_EXTRA_CA_CERTS: options.nodeExtraCaCerts }
      : {}),
  }
}

export function shouldUseHarnessRuntimeEnv(env: NodeJS.ProcessEnv): boolean {
  // Keep this small classifier aligned with packages/deployment/src/runtime.ts.
  // The harness kernel cannot depend on the optional deployment package.
  const configuredRuntime = env.DEPLOYMENT_RUNTIME?.trim()

  switch (configuredRuntime) {
    case "local":
      return true
    case "self-hosted":
    case "vercel":
      return false
    case "":
    case undefined:
      return ![env.VERCEL, env.VERCEL_ENV, env.VERCEL_RELATED_PROJECTS, env.VERCEL_URL].some(
        Boolean
      )
    default:
      throw new Error(
        `Invalid DEPLOYMENT_RUNTIME "${configuredRuntime}". Expected local, self-hosted, or vercel.`
      )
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

  const bootstrapEnv = Command.make(
    "bootstrap-env",
    {
      force: Flag.boolean("force").pipe(
        Flag.withDescription("Overwrite an existing root local env file")
      ),
    },
    (config) => toHandler(runBootstrapEnvEffect(options, { force: config.force }))
  ).pipe(Command.withDescription("Copy .env.example to a private root .env.local"))

  const setup = Command.make("setup", {}, () => toHandler(runSetupEffect(options))).pipe(
    Command.withDescription("Derive and write current worktree runtime files")
  )

  const resources = makeHarnessResourcesCommand(options, setExitCode)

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

  const rename = Command.make(
    "rename",
    {
      check: Flag.boolean("check").pipe(
        Flag.withDescription("Report whether project identity is current without writing")
      ),
      dryRun: Flag.boolean("dry-run").pipe(
        Flag.withDescription("Preview project identity changes without writing")
      ),
      projectName: Argument.string("project-name").pipe(
        Argument.withDescription("New project name; normalized to a lowercase slug")
      ),
    },
    (config) =>
      toHandler(
        runRenameEffect(options, {
          check: config.check,
          dryRun: config.dryRun,
          projectName: config.projectName,
        })
      )
  ).pipe(Command.withDescription("Rename tracked project identity without changing @repo scope"))

  const signoffSetup = Command.make(
    "setup",
    {
      check: Flag.boolean("check").pipe(
        Flag.withDescription("Verify the reviewed gh-signoff revision without installing")
      ),
    },
    (config) => toHandler(runSignoffSetupEffect(options, { check: config.check }))
  ).pipe(Command.withDescription("Install or verify the reviewed gh-signoff revision"))

  const signoffCi = Command.make("ci", {}, () =>
    toHandler(runSignoffCiCommandEffect(options))
  ).pipe(Command.withDescription("Run the canonical PR gate and sign the exact pushed commit"))

  const signoffStatus = Command.make("status", {}, () =>
    toHandler(runSignoffStatusEffect(options))
  ).pipe(Command.withDescription("Report signoff/ci status for the current commit"))

  const signoff = Command.make("signoff").pipe(
    Command.withDescription("Manage repository-owned local CI signoff"),
    Command.withSubcommands([signoffSetup, signoffCi, signoffStatus])
  )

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
        command: "pnpm harness exec -- pnpm --filter app dev:next",
        description: "Use -- before child commands that contain flags",
      },
    ])
  )

  const portlessService = Command.make(
    "service",
    {
      service: Argument.choice("service", [...HARNESS_SERVICE_KEYS]).pipe(
        Argument.withDescription("Harness service to register")
      ),
      command: Argument.string("command").pipe(
        Argument.withDescription("Command and arguments to run behind Portless"),
        Argument.variadic({ min: 1 })
      ),
    },
    (config) =>
      toHandler(
        runPortlessServiceCommandEffect(options, {
          commandArgs: config.command,
          serviceKey: config.service,
        })
      )
  ).pipe(
    Command.withDescription("Serialize one harness-owned Portless service registration"),
    Command.withExamples([
      {
        command: "pnpm harness portless service app -- pnpm --filter app dev:next",
        description: "Register the app route before running the development server",
      },
    ])
  )

  const portless = Command.make("portless").pipe(
    Command.withDescription("Manage deterministic Portless service registration"),
    Command.withSubcommands([portlessService])
  )

  return Command.make("harness").pipe(
    Command.withDescription("Manage harness worktree runtime state"),
    Command.withSubcommands([
      bootstrapEnv,
      resources,
      setup,
      doctor,
      db,
      cleanupDev,
      rename,
      signoff,
      codex,
      mcp,
      exec,
      portless,
    ]),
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

function isPortlessServicePassthroughRequest(argv: readonly string[]): boolean {
  return (
    argv[0] === "portless" &&
    argv[1] === "service" &&
    argv[2] !== undefined &&
    argv[2] !== "--help" &&
    argv[2] !== "-h"
  )
}

const runBootstrapEnvEffect = Effect.fn("harness.cli.bootstrapEnv")(function* (
  options: HarnessCliOptions,
  config: { readonly force: boolean }
) {
  const repoRoot = yield* resolveHarnessRepoRootEffect(options.cwd)
  const result = yield* setupRootLocalEnvEffect({
    force: config.force,
    repoRoot,
  })

  yield* writeStdout(
    options,
    result.created
      ? `Prepared root local env: ${result.envPath}\n`
      : [
          `Root local env already exists: ${result.envPath}`,
          "Use `pnpm harness bootstrap-env --force` to overwrite it from `.env.example`.",
        ].join("\n") + "\n"
  )

  return ok()
})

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
      `Web URL: ${result.workspace.webUrl}`,
      `Web direct URL: ${result.workspace.webDirectUrl}`,
      `Email URL: ${result.workspace.emailUrl}`,
      `Email direct URL: ${result.workspace.emailDirectUrl}`,
      `Portless proxy port: ${result.workspace.portlessProxyPort}`,
      `Studio URL: ${result.workspace.studioUrl}`,
      `Studio Drizzle URL: ${result.workspace.studioDrizzleUrl}`,
      `Studio direct URL: ${result.workspace.studioDirectUrl}`,
      `Studio bridge direct URL: ${result.workspace.studioBridgeDirectUrl}`,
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

const runRenameEffect = Effect.fn("harness.cli.rename")(function* (
  options: HarnessCliOptions,
  config: { readonly check: boolean; readonly dryRun: boolean; readonly projectName: string }
) {
  if (config.check && config.dryRun) {
    return yield* usageError("Use either --check or --dry-run, not both.\n")
  }

  const repoRoot = yield* resolveHarnessRepoRootEffect(options.cwd)
  const harnessConfig = yield* loadHarnessConfigEffect({ cwd: repoRoot })
  const mode: ProjectRenameMode = config.check ? "check" : config.dryRun ? "dry-run" : "write"
  const result = yield* renameProjectEffect({
    currentProjectName: harnessConfig.projectName,
    mode,
    projectName: config.projectName,
    repoRoot,
  })

  yield* writeStdout(options, `${JSON.stringify(result, null, 2)}\n`)

  return ok(result.ok ? 0 : 1)
})

const runSignoffSetupEffect = Effect.fn("harness.cli.signoff.setup")(function* (
  options: HarnessCliOptions,
  config: { readonly check: boolean }
) {
  const result = yield* setupSignoffEffect({
    check: config.check,
    cwd: options.cwd,
    env: options.env,
  })

  yield* writeStdout(options, `${JSON.stringify(result, null, 2)}\n`)

  return ok(result.ok ? 0 : 1)
})

const runSignoffCiCommandEffect = Effect.fn("harness.cli.signoff.ci")(function* (
  options: HarnessCliOptions
) {
  const result = yield* runSignoffCiEffect({
    cwd: options.cwd,
    env: options.env,
  })

  yield* writeStdout(options, `${JSON.stringify(result, null, 2)}\n`)

  return ok(result.ok ? 0 : 1)
})

const runSignoffStatusEffect = Effect.fn("harness.cli.signoff.status")(function* (
  options: HarnessCliOptions
) {
  const result = yield* readCurrentSignoffStatusEffect({
    cwd: options.cwd,
    env: options.env,
  })

  yield* writeStdout(options, `${JSON.stringify(result, null, 2)}\n`)

  return ok(result.ok ? 0 : 1)
})

const runCodexSetupEffect = Effect.fn("harness.cli.codex.setup")(function* (
  options: HarnessCliOptions,
  config: { readonly force: boolean }
) {
  const repoRoot = yield* resolveHarnessRepoRootEffect(options.cwd)
  const result = yield* setupCodexLocalEnvEffect({
    force: config.force,
    repoRoot,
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
  const repoRoot = yield* resolveHarnessRepoRootEffect(options.cwd)
  const result = yield* startCodexEffect({
    args,
    env: options.env,
    repoRoot,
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

const runExecEffect = Effect.fn("harness.cli.exec.raw")(function* (options: HarnessCliOptions) {
  const args = options.argv.slice(1)
  const commandArgs = args[0] === "--" ? args.slice(1) : args

  return yield* runExecCommandEffect(options, commandArgs)
})

const runExecCommandEffect = Effect.fn("harness.cli.exec")(function* (
  options: HarnessCliOptions,
  commandArgs: readonly string[]
) {
  if (commandArgs.length === 0 || commandArgs[0] === undefined || commandArgs[0].length === 0) {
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
    const nodeExtraCaCerts = yield* resolveNodeExtraCaCertsEffect({
      portlessHttps: runtimeEnv.PORTLESS_HTTPS,
      portlessStateDir: runtimeEnv.PORTLESS_STATE_DIR,
      shellEnv: options.env,
    })

    childEnv = mergeHarnessExecEnv({
      nodeExtraCaCerts,
      runtimeEnv,
      shellEnv: options.env,
      workspaceSource: context.workspace.source,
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

const runPortlessServicePassthroughEffect = Effect.fn("harness.cli.portless.service.raw")(
  function* (options: HarnessCliOptions) {
    const serviceKey = options.argv[2]
    const args = options.argv.slice(3)
    const commandArgs = args[0] === "--" ? args.slice(1) : args

    if (!isHarnessServiceKey(serviceKey)) {
      return yield* usageError(
        `Usage: pnpm harness portless service <${HARNESS_SERVICE_KEYS.join("|")}> -- <command>\n`
      )
    }

    return yield* runPortlessServiceCommandEffect(options, {
      commandArgs,
      serviceKey,
    })
  }
)

const runPortlessServiceCommandEffect = Effect.fn("harness.cli.portless.service")(function* (
  options: HarnessCliOptions,
  config: {
    readonly commandArgs: readonly string[]
    readonly serviceKey: HarnessServiceKey
  }
) {
  const binary = config.commandArgs[0]

  if (binary === undefined || binary.length === 0) {
    return yield* usageError(
      `Usage: pnpm harness portless service ${config.serviceKey} -- <command>\n`
    )
  }

  const context = yield* resolveContextEffect({ options })
  const runtimeEnv = yield* readRuntimeEnvEffect({ context })
  const nodeExtraCaCerts = yield* resolveNodeExtraCaCertsEffect({
    portlessHttps: runtimeEnv.PORTLESS_HTTPS,
    portlessStateDir: runtimeEnv.PORTLESS_STATE_DIR,
    shellEnv: options.env,
  })
  const childEnv = mergeHarnessExecEnv({
    nodeExtraCaCerts,
    runtimeEnv,
    shellEnv: options.env,
    workspaceSource: context.workspace.source,
  })
  const service = context.resources.services[config.serviceKey]
  const exitCode = yield* launchPortlessServiceEffect({
    command: binary,
    commandArgs: config.commandArgs.slice(1),
    cwd: context.repoRoot,
    env: childEnv,
    hostname: service.host,
    port: service.port,
    serviceName: service.serviceName,
  })

  return ok(exitCode)
})

function isHarnessServiceKey(value: string | undefined): value is HarnessServiceKey {
  return value !== undefined && HARNESS_SERVICE_KEYS.some((serviceKey) => serviceKey === value)
}

const resolveContextEffect = Effect.fn("harness.cli.resolveContext")(function* ({
  options,
}: {
  options: HarnessCliOptions
}) {
  return yield* resolveHarnessContextEffect({
    cwd: options.cwd,
    env: options.env,
    resourceRegistryPath: options.resourceRegistryPath,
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

function resolveNodeExtraCaCertsEffect(options: {
  readonly portlessHttps: string | undefined
  readonly portlessStateDir: string | undefined
  readonly shellEnv: NodeJS.ProcessEnv
}): Effect.Effect<string | undefined> {
  return provideHarnessPlatform(
    Effect.gen(function* () {
      const fs = yield* HarnessFileSystem

      if (
        options.shellEnv.NODE_EXTRA_CA_CERTS !== undefined &&
        options.shellEnv.NODE_EXTRA_CA_CERTS.length > 0
      ) {
        return options.shellEnv.NODE_EXTRA_CA_CERTS
      }

      if (options.portlessHttps !== "1") {
        return undefined
      }

      if (options.portlessStateDir === undefined || options.portlessStateDir.length === 0) {
        return undefined
      }

      const portlessCaPath = path.join(options.portlessStateDir, "ca.pem")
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
