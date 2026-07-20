import path from "node:path"

import { Effect } from "effect"

import { type ResolvedHarnessConfig, loadHarnessConfigEffect } from "./config.js"
import { type EnvRecord, mergeEnvRecords, parseEnvFile } from "./env.js"
import { HarnessContextResolveError } from "./errors.js"
import { HarnessFileSystem, HarnessGit, provideHarnessPlatform } from "./platform.js"
import { type HarnessResources, buildHarnessResources } from "./resources.js"
import { createHarnessRuntimeEnvRecord } from "./runtime-env.js"
import { resolveWorkspaceSlug } from "./workspace.js"

export type HarnessContext = {
  config: ResolvedHarnessConfig
  env: {
    derived: EnvRecord
    ignoredLocalKeys: string[]
    local: EnvRecord
    localOverlayExists: boolean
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
  postgres: {
    baseDatabaseUrl: string
    baseDatabaseUrlSource: HarnessPostgresBaseDatabaseUrlSource
  }
  repoRoot: string
  resources: HarnessResources
  workspace: {
    diagnostics: HarnessWorkspaceDiagnostics
    gitBranch?: string
    slug: string
  }
}

type HarnessPostgresBaseDatabaseUrlSource = "default" | "local" | "process"

type HarnessWorkspaceDiagnostics = {
  gitBranch: HarnessGitBranchResolution
  repoRoot: HarnessRepoRootResolution
}

type HarnessRepoRootResolution = {
  source: "cwd-fallback" | "git"
  warning: string | null
}

type HarnessGitBranchResolution = {
  status: "detached" | "resolved" | "unavailable"
  warning: string | null
}

type ResolvedRepoRoot = HarnessRepoRootResolution & {
  path: string
}

type ResolvedGitBranch = HarnessGitBranchResolution & {
  branch?: string
}

export async function resolveHarnessContext(options: {
  cwd: string
  env?: NodeJS.ProcessEnv
}): Promise<HarnessContext> {
  return Effect.runPromise(resolveHarnessContextEffect(options))
}

export const resolveHarnessContextEffect = Effect.fn("harness.context.resolve")(
  function* (options: { cwd: string; env?: NodeJS.ProcessEnv }) {
    return yield* provideHarnessPlatform(resolveHarnessContextProgram(options))
  }
)

const resolveHarnessContextProgram = Effect.fn("harness.context.resolve.program")(
  function* (options: { cwd: string; env?: NodeJS.ProcessEnv }) {
    const repoRootResolution = yield* resolveRepoRootEffect(options.cwd)
    const repoRoot = repoRootResolution.path
    const config = yield* mapContextError(loadHarnessConfigEffect({ cwd: repoRoot }))
    const processEnv = options.env ?? process.env
    const localOverlayPath = path.join(repoRoot, ".env.local")
    const localOverlay = yield* mapContextError(
      readRootLocalOverlayEnvEffect(localOverlayPath, config)
    )
    const localEnv = localOverlay.values
    const gitBranchResolution = yield* readGitBranchEffect(repoRoot)
    const workspaceSlug = yield* mapContextError(
      Effect.try({
        try: () =>
          resolveWorkspaceSlug({
            cwdBasename: path.basename(repoRoot),
            cwdParentBasename: path.basename(path.dirname(repoRoot)),
            override:
              processEnv[config.workspace.envVar] ??
              localEnv[config.workspace.envVar] ??
              config.workspace.slug,
            projectName: config.projectName,
          }),
        catch: (cause) => cause,
      })
    )
    const stateDir = path.resolve(repoRoot, config.paths.stateDir)
    const processBaseDatabaseUrl = processEnv[config.postgres.baseUrlEnvVar]
    const localBaseDatabaseUrl = localEnv[config.postgres.baseUrlEnvVar]
    const baseDatabaseUrlSource: HarnessPostgresBaseDatabaseUrlSource =
      processBaseDatabaseUrl !== undefined
        ? "process"
        : localBaseDatabaseUrl !== undefined
          ? "local"
          : "default"
    const baseDatabaseUrl =
      baseDatabaseUrlSource === "process"
        ? (processBaseDatabaseUrl ?? "")
        : baseDatabaseUrlSource === "local"
          ? (localBaseDatabaseUrl ?? "")
          : config.postgres.defaultBaseUrl
    const resources = yield* mapContextError(
      Effect.try({
        try: () =>
          buildHarnessResources({
            api: config.api,
            app: config.app,
            baseDatabaseUrl,
            databasePrefix: config.postgres.databasePrefix,
            email: config.email,
            portlessProxyPort: config.portless.proxyPort,
            stateDir,
            studio: config.studio,
            web: config.web,
            workspaceSlug,
          }),
        catch: (cause) => cause,
      })
    )
    const derivedEnv = createHarnessRuntimeEnvRecord({
      resources,
      stateDir,
      workspaceSlug,
    })
    const resolvedEnv = mergeEnvRecords(localEnv, derivedEnv)

    return {
      config,
      env: {
        derived: derivedEnv,
        ignoredLocalKeys: localOverlay.ignoredKeys,
        local: localEnv,
        localOverlayExists: localOverlay.exists,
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
      postgres: {
        baseDatabaseUrl,
        baseDatabaseUrlSource,
      },
      repoRoot,
      resources,
      workspace: {
        diagnostics: {
          gitBranch: {
            status: gitBranchResolution.status,
            warning: gitBranchResolution.warning,
          },
          repoRoot: {
            source: repoRootResolution.source,
            warning: repoRootResolution.warning,
          },
        },
        gitBranch: gitBranchResolution.branch,
        slug: workspaceSlug,
      },
    }
  }
)

const resolveRepoRootEffect = Effect.fn("harness.context.resolveRepoRoot")((cwd: string) =>
  Effect.gen(function* () {
    const git = yield* HarnessGit
    const repoRoot = yield* git.readRepoRoot(cwd).pipe(Effect.option)

    if (repoRoot._tag === "Some") {
      const resolved: ResolvedRepoRoot = {
        path: repoRoot.value.trim(),
        source: "git",
        warning: null,
      }

      return resolved
    }

    const fallback: ResolvedRepoRoot = {
      path: path.resolve(cwd),
      source: "cwd-fallback",
      warning: "Git repo root could not be resolved; using the current working directory.",
    }

    return fallback
  })
)

const readGitBranchEffect = Effect.fn("harness.context.readGitBranch")((cwd: string) =>
  Effect.gen(function* () {
    const git = yield* HarnessGit
    const branch = yield* git.readCurrentBranch(cwd).pipe(Effect.option)

    if (branch._tag === "None") {
      const unavailable: ResolvedGitBranch = {
        status: "unavailable",
        warning:
          "Git branch could not be resolved; workspace resources still derive from the path.",
      }

      return unavailable
    }

    const trimmedBranch = branch.value.trim()

    if (!trimmedBranch || trimmedBranch === "HEAD") {
      const detached: ResolvedGitBranch = {
        status: "detached",
        warning: "Git checkout is detached; no branch is recorded in harness diagnostics.",
      }

      return detached
    }

    const resolved: ResolvedGitBranch = {
      branch: trimmedBranch,
      status: "resolved",
      warning: null,
    }

    return resolved
  })
)

function mapContextError<A, E, R>(
  effect: Effect.Effect<A, E, R>
): Effect.Effect<A, HarnessContextResolveError, R> {
  return Effect.mapError(effect, (cause) => new HarnessContextResolveError({ cause }))
}

const readRootLocalOverlayEnvEffect = Effect.fn("harness.context.readRootLocalOverlayEnv")(
  function* (filePath: string, config: Pick<ResolvedHarnessConfig, "postgres" | "workspace">) {
    const fs = yield* HarnessFileSystem
    const fileExists = yield* fs.exists(filePath)

    if (!fileExists) {
      return {
        exists: false,
        ignoredKeys: [],
        values: {},
      }
    }

    const contents = yield* fs.readText(filePath, {
      operation: "Reading root harness .env.local overlay",
    })

    return readRootLocalOverlayEnv(contents, config)
  }
)

function readRootLocalOverlayEnv(
  contents: string,
  config: Pick<ResolvedHarnessConfig, "postgres" | "workspace">
): {
  exists: boolean
  ignoredKeys: string[]
  values: EnvRecord
} {
  const env = parseEnvFile(contents)
  const allowedKeys = new Set([config.postgres.baseUrlEnvVar, config.workspace.envVar])
  const ignoredKeys = Object.keys(env)
    .filter((key) => !allowedKeys.has(key))
    .sort()
  const values = Object.fromEntries(
    Object.entries(env).filter(([key]) => allowedKeys.has(key))
  ) as EnvRecord

  return {
    exists: true,
    ignoredKeys,
    values,
  }
}
