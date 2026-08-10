import { Effect } from "effect"

import type { HarnessContext } from "../context.js"
import { redactUrl } from "../env.js"
import { HarnessDoctorCheckError } from "../errors.js"
import { provideHarnessPlatform } from "../platform.js"
import {
  inspectLocalEnvEffect,
  inspectRuntimeEnvEffect,
  inspectRuntimeFilesEffect,
  inspectWorkspaceManifestEffect,
} from "./files.js"
import { checkPortlessStateEffect } from "./portless.js"
import { checkDrizzleMigrationsEffect, checkPostgresConnectionEffect } from "./postgres.js"
import { checkDirectServices, checkDirectServicesEffect } from "./services.js"
import { checkRequiredTools, checkRequiredToolsEffect } from "./tools.js"
import type {
  HarnessDoctorReport,
  MigrationsChecker,
  PortlessChecker,
  PostgresChecker,
  PostgresDoctorStatus,
  TcpPortChecker,
  ToolChecker,
} from "./types.js"
import { isPostgresUrl } from "./utils.js"

type CreateDoctorReportOptions = {
  checkMigrations?: MigrationsChecker
  checkPostgres?: PostgresChecker
  checkPortless?: PortlessChecker
  checkTcpPort?: TcpPortChecker
  checkTool?: ToolChecker
}

export const createDoctorReportEffect = Effect.fn("harness.doctor.createReport")(function* (
  context: HarnessContext,
  options: CreateDoctorReportOptions = {}
) {
  return yield* provideHarnessPlatform(createDoctorReportProgram(context, options))
})

const createDoctorReportProgram = Effect.fn("harness.doctor.createReport.program")(function* (
  context: HarnessContext,
  options: CreateDoctorReportOptions = {}
) {
  const files = yield* doctorCheckEffect("runtime-files", inspectRuntimeFilesEffect(context))
  const localEnv = yield* doctorCheckEffect("local-env", inspectLocalEnvEffect(context))
  const runtimeEnv = yield* doctorCheckEffect("runtime-env", inspectRuntimeEnvEffect(context))
  const manifest = yield* doctorCheckEffect(
    "workspace-manifest",
    inspectWorkspaceManifestEffect(context)
  )
  const toolChecker = options.checkTool
  const tcpPortChecker = options.checkTcpPort
  const postgresChecker = options.checkPostgres
  const migrationsChecker = options.checkMigrations
  const portlessChecker = options.checkPortless
  const tools = toolChecker
    ? yield* syncDoctorCheck("required-tools", () => checkRequiredTools(context, toolChecker))
    : yield* doctorCheckEffect("required-tools", checkRequiredToolsEffect(context))
  const services = tcpPortChecker
    ? yield* promiseDoctorCheck("direct-services", () =>
        checkDirectServices(context, tcpPortChecker)
      )
    : yield* doctorCheckEffect("direct-services", checkDirectServicesEffect(context))
  const urlValid = isPostgresUrl(context.resources.databaseUrl)
  const postgresConnection = postgresChecker
    ? yield* promiseDoctorCheck("postgres-connection", () =>
        postgresChecker(context.resources.databaseUrl)
      )
    : yield* doctorCheckEffect(
        "postgres-connection",
        checkPostgresConnectionEffect(context.resources.databaseUrl)
      )
  const migrations = migrationsChecker
    ? yield* promiseDoctorCheck("drizzle-migrations", () =>
        migrationsChecker({
          databaseUrl: context.resources.databaseUrl,
          repoRoot: context.repoRoot,
        })
      )
    : yield* doctorCheckEffect(
        "drizzle-migrations",
        checkDrizzleMigrationsEffect({
          databaseUrl: context.resources.databaseUrl,
          repoRoot: context.repoRoot,
        })
      )
  const portless = portlessChecker
    ? yield* promiseDoctorCheck("portless-state", () => portlessChecker(context))
    : yield* doctorCheckEffect(
        "portless-state",
        checkPortlessStateEffect(context, {
          checkPort: tcpPortChecker,
        })
      )

  return {
    ok:
      Object.values(files).every(Boolean) &&
      runtimeEnv.valid &&
      runtimeEnv.mismatchedKeys.length === 0 &&
      manifest.validJson &&
      manifest.matchesCurrentContext &&
      Object.values(tools).every((tool) => tool.available) &&
      urlValid &&
      postgresConnection.reachable &&
      migrations.current,
    config: {
      projectName: context.config.projectName,
      stateDir: context.paths.stateDir,
    },
    files,
    localEnv,
    manifest,
    migrations,
    portless,
    postgres: {
      databaseName: context.resources.databaseName,
      databaseUrl: redactUrl(context.resources.databaseUrl),
      error: postgresConnection.error,
      recommendedFix: createPostgresRecommendedFix({
        context,
        status: postgresConnection.status,
        urlValid,
      }),
      reachable: postgresConnection.reachable,
      status: postgresConnection.status,
      urlValid,
    },
    repoRoot: context.repoRoot,
    resources: {
      apiDirectUrl: context.resources.apiDirectUrl,
      apiHost: context.resources.apiHost,
      apiPort: context.resources.apiPort,
      apiServiceName: context.resources.apiServiceName,
      apiUrl: context.resources.apiUrl,
      appDirectUrl: context.resources.appDirectUrl,
      appHost: context.resources.appHost,
      appPort: context.resources.appPort,
      appServiceName: context.resources.appServiceName,
      appUrl: context.resources.appUrl,
      browserProfilePath: context.resources.browserProfilePath,
      emailDirectUrl: context.resources.emailDirectUrl,
      emailHost: context.resources.emailHost,
      emailPort: context.resources.emailPort,
      emailServiceName: context.resources.emailServiceName,
      emailUrl: context.resources.emailUrl,
      portlessProxyPort: context.resources.portlessProxyPort,
      portlessProtocol: context.resources.portlessProtocol,
      studioBridgeDirectUrl: context.resources.studioBridgeDirectUrl,
      studioBridgePort: context.resources.studioBridgePort,
      studioDrizzleUrl: context.resources.studioDrizzleUrl,
      studioDirectUrl: context.resources.studioDirectUrl,
      studioHost: context.resources.studioHost,
      studioPort: context.resources.studioPort,
      studioServiceName: context.resources.studioServiceName,
      studioUrl: context.resources.studioUrl,
      webDirectUrl: context.resources.webDirectUrl,
      webHost: context.resources.webHost,
      webPort: context.resources.webPort,
      webServiceName: context.resources.webServiceName,
      webUrl: context.resources.webUrl,
    },
    runtimeEnv,
    services,
    tools,
    workspace: {
      diagnostics: context.workspace.diagnostics,
      gitBranch: context.workspace.gitBranch ?? null,
      resourceLeaseId: context.resourceLease.id,
      slug: context.workspace.slug,
      source: context.workspace.source,
    },
  }
})

function createPostgresRecommendedFix(input: {
  readonly context: HarnessContext
  readonly status: PostgresDoctorStatus
  readonly urlValid: boolean
}): string[] {
  if (input.status === "connected") {
    return []
  }

  if (!input.urlValid || input.status === "invalid-url") {
    return [
      `Set ${input.context.config.postgres.baseUrlEnvVar} to a postgres:// or postgresql:// URL in root .env.local.`,
      "Then run `pnpm runtime:setup && pnpm db:setup`.",
    ]
  }

  if (input.status === "missing-database") {
    return ["Run `pnpm db:setup` to create the current worktree database."]
  }

  const fix = [
    "Ensure Docker or your local Postgres service is running.",
    "Check whether Postgres is listening on another local port.",
    `If the host or port differs, set ${input.context.config.postgres.baseUrlEnvVar} in root .env.local.`,
    "Then run `pnpm runtime:setup && pnpm db:setup`.",
  ]

  if (!input.context.env.localOverlayExists) {
    fix.splice(
      2,
      0,
      "Run `pnpm harness bootstrap-env` before first setup to create the private root .env.local."
    )
  }

  return fix
}

export async function createDoctorReport(
  context: HarnessContext,
  options: CreateDoctorReportOptions = {}
): Promise<HarnessDoctorReport> {
  return Effect.runPromise(createDoctorReportEffect(context, options))
}

function syncDoctorCheck<A>(
  check: string,
  run: () => A
): Effect.Effect<A, HarnessDoctorCheckError> {
  return Effect.try({
    try: run,
    catch: (cause) => new HarnessDoctorCheckError({ cause, check }),
  })
}

function promiseDoctorCheck<A>(
  check: string,
  run: () => Promise<A>
): Effect.Effect<A, HarnessDoctorCheckError> {
  return Effect.tryPromise({
    try: run,
    catch: (cause) => new HarnessDoctorCheckError({ cause, check }),
  })
}

function doctorCheckEffect<A, E, R>(
  check: string,
  effect: Effect.Effect<A, E, R>
): Effect.Effect<A, HarnessDoctorCheckError, R> {
  return Effect.mapError(effect, (cause) => new HarnessDoctorCheckError({ cause, check }))
}
