import { type HarnessContext } from "../context.js"
import { redactUrl } from "../env.js"
import {
  inspectLocalEnv,
  inspectRuntimeEnv,
  inspectRuntimeFiles,
  inspectWorkspaceManifest,
} from "./files.js"
import { checkPortlessState, checkServiceUrl } from "./portless.js"
import { checkDrizzleMigrations, checkPostgresConnection } from "./postgres.js"
import { checkDirectServices, checkTcpPort } from "./services.js"
import { checkRequiredTools, checkTool } from "./tools.js"
import {
  type HarnessDoctorReport,
  type MigrationsChecker,
  type PortlessChecker,
  type PostgresChecker,
  type TcpPortChecker,
  type ToolChecker,
} from "./types.js"
import { isPostgresUrl } from "./utils.js"

export async function createDoctorReport(
  context: HarnessContext,
  options: {
    checkMigrations?: MigrationsChecker
    checkPostgres?: PostgresChecker
    checkPortless?: PortlessChecker
    checkTcpPort?: TcpPortChecker
    checkTool?: ToolChecker
  } = {}
): Promise<HarnessDoctorReport> {
  const files = inspectRuntimeFiles(context)
  const localEnv = inspectLocalEnv(context)
  const runtimeEnv = inspectRuntimeEnv(context)
  const manifest = inspectWorkspaceManifest(context)
  const tools = checkRequiredTools(context, options.checkTool ?? checkTool)
  const services = await checkDirectServices(context, options.checkTcpPort ?? checkTcpPort)
  const urlValid = isPostgresUrl(context.resources.databaseUrl)
  const postgresConnection = await (options.checkPostgres ?? checkPostgresConnection)(
    context.resources.databaseUrl
  )
  const [migrations, portless] = await Promise.all([
    (options.checkMigrations ?? checkDrizzleMigrations)({
      databaseUrl: context.resources.databaseUrl,
      repoRoot: context.repoRoot,
    }),
    options.checkPortless
      ? options.checkPortless(context)
      : checkPortlessState(context, {
          checkPort: options.checkTcpPort ?? checkTcpPort,
          checkUrl: checkServiceUrl,
        }),
  ])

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
      studioDirectUrl: context.resources.studioDirectUrl,
      studioHost: context.resources.studioHost,
      studioPort: context.resources.studioPort,
      studioServiceName: context.resources.studioServiceName,
      studioUrl: context.resources.studioUrl,
    },
    runtimeEnv,
    services,
    tools,
    workspace: {
      gitBranch: context.workspace.gitBranch ?? null,
      slug: context.workspace.slug,
    },
  }
}
