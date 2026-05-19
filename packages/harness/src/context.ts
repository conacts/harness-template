import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"

import { type ResolvedHarnessConfig, loadHarnessConfig } from "./config.js"
import { type EnvRecord, mergeEnvRecords, parseEnvFile } from "./env.js"
import { type HarnessResources, buildHarnessResources } from "./resources.js"
import { resolveWorkspaceSlug } from "./workspace.js"

export type HarnessContext = {
  config: ResolvedHarnessConfig
  env: {
    derived: EnvRecord
    local: EnvRecord
    resolved: EnvRecord
  }
  paths: {
    browserProfile: string
    localOverlay: string
    resolvedEnv: string
    stateDir: string
    workspaceEnv: string
    workspaceJson: string
  }
  repoRoot: string
  resources: HarnessResources
  workspace: {
    gitBranch?: string
    slug: string
  }
}

export async function resolveHarnessContext(options: {
  cwd: string
  env?: NodeJS.ProcessEnv
}): Promise<HarnessContext> {
  const repoRoot = resolveRepoRoot(options.cwd)
  const config = await loadHarnessConfig({ cwd: repoRoot })
  const processEnv = options.env ?? process.env
  const localOverlayPath = path.join(repoRoot, ".env.local")
  const localEnv = readEnvFile(localOverlayPath)
  const gitBranch = readGitBranch(repoRoot)
  const workspaceSlug = resolveWorkspaceSlug({
    cwdBasename: path.basename(repoRoot),
    cwdParentBasename: path.basename(path.dirname(repoRoot)),
    override:
      processEnv[config.workspace.envVar] ??
      localEnv[config.workspace.envVar] ??
      config.workspace.slug,
    projectName: config.projectName,
  })
  const stateDir = path.resolve(repoRoot, config.paths.stateDir)
  const baseDatabaseUrl =
    processEnv[config.postgres.baseUrlEnvVar] ??
    localEnv[config.postgres.baseUrlEnvVar] ??
    config.postgres.defaultBaseUrl
  const resources = buildHarnessResources({
    api: config.api,
    app: config.app,
    baseDatabaseUrl,
    databasePrefix: config.postgres.databasePrefix,
    email: config.email,
    stateDir,
    studio: config.studio,
    workspaceSlug,
  })
  const derivedEnv: EnvRecord = {
    BETTER_AUTH_SECRET: resources.betterAuthSecret,
    BETTER_AUTH_URL: resources.betterAuthUrl,
    DATABASE_URL: resources.databaseUrl,
    HARNESS_API_DIRECT_URL: resources.apiDirectUrl,
    HARNESS_API_HOST: resources.apiHost,
    HARNESS_API_PORT: String(resources.apiPort),
    HARNESS_API_SERVICE_NAME: resources.apiServiceName,
    HARNESS_API_URL: resources.apiUrl,
    HARNESS_APP_DIRECT_URL: resources.appDirectUrl,
    HARNESS_APP_HOST: resources.appHost,
    HARNESS_APP_PORT: String(resources.appPort),
    HARNESS_APP_SERVICE_NAME: resources.appServiceName,
    HARNESS_APP_URL: resources.appUrl,
    HARNESS_BROWSER_PROFILE: resources.browserProfilePath,
    HARNESS_DATABASE_NAME: resources.databaseName,
    HARNESS_EMAIL_DIRECT_URL: resources.emailDirectUrl,
    HARNESS_EMAIL_HOST: resources.emailHost,
    HARNESS_EMAIL_PORT: String(resources.emailPort),
    HARNESS_EMAIL_SERVICE_NAME: resources.emailServiceName,
    HARNESS_EMAIL_URL: resources.emailUrl,
    HARNESS_STUDIO_DIRECT_URL: resources.studioDirectUrl,
    HARNESS_STUDIO_HOST: resources.studioHost,
    HARNESS_STUDIO_PORT: String(resources.studioPort),
    HARNESS_STUDIO_SERVICE_NAME: resources.studioServiceName,
    HARNESS_STUDIO_URL: resources.studioUrl,
    HARNESS_STATE_DIR: stateDir,
    HARNESS_WORKSPACE: workspaceSlug,
    NEXT_PUBLIC_API_URL: resources.apiUrl,
    NEXT_PUBLIC_WEB_URL: resources.appUrl,
  }
  const resolvedEnv = mergeEnvRecords(localEnv, derivedEnv)

  return {
    config,
    env: {
      derived: derivedEnv,
      local: localEnv,
      resolved: resolvedEnv,
    },
    paths: {
      browserProfile: resources.browserProfilePath,
      localOverlay: localOverlayPath,
      resolvedEnv: path.join(stateDir, "local", "resolved.env"),
      stateDir,
      workspaceEnv: path.join(stateDir, "workspace.env"),
      workspaceJson: path.join(stateDir, "workspace.json"),
    },
    repoRoot,
    resources,
    workspace: {
      gitBranch,
      slug: workspaceSlug,
    },
  }
}

function resolveRepoRoot(cwd: string): string {
  try {
    return execFileSync("git", ["rev-parse", "--show-toplevel"], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim()
  } catch {
    return path.resolve(cwd)
  }
}

function readGitBranch(cwd: string): string | undefined {
  try {
    const branch = execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], {
      cwd,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    }).trim()

    return branch || undefined
  } catch {
    return undefined
  }
}

function readEnvFile(filePath: string): EnvRecord {
  if (!fs.existsSync(filePath)) {
    return {}
  }

  return parseEnvFile(fs.readFileSync(filePath, "utf8"))
}
