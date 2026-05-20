import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"

import { Effect } from "effect"

import { type ResolvedHarnessConfig, loadHarnessConfigEffect } from "./config.js"
import { type EnvRecord, mergeEnvRecords, parseEnvFile } from "./env.js"
import { HarnessContextResolveError, HarnessFileSystemError } from "./errors.js"
import { type HarnessResources, buildHarnessResources } from "./resources.js"
import { createHarnessRuntimeEnvRecord } from "./runtime-env.js"
import { resolveWorkspaceSlug } from "./workspace.js"

export type HarnessContext = {
  config: ResolvedHarnessConfig
  env: {
    derived: EnvRecord
    ignoredLocalKeys: string[]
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
  return Effect.runPromise(resolveHarnessContextEffect(options))
}

export const resolveHarnessContextEffect = Effect.fn("harness.context.resolve")(
  function* (options: { cwd: string; env?: NodeJS.ProcessEnv }) {
    const repoRoot = yield* resolveRepoRootEffect(options.cwd)
    const config = yield* mapContextError(loadHarnessConfigEffect({ cwd: repoRoot }))
    const processEnv = options.env ?? process.env
    const localOverlayPath = path.join(repoRoot, ".env.local")
    const localOverlay = yield* mapContextError(
      readRootLocalOverlayEnvEffect(localOverlayPath, config)
    )
    const localEnv = localOverlay.values
    const gitBranch = yield* readGitBranchEffect(repoRoot)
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
    const baseDatabaseUrl =
      processEnv[config.postgres.baseUrlEnvVar] ??
      localEnv[config.postgres.baseUrlEnvVar] ??
      config.postgres.defaultBaseUrl
    const resources = yield* mapContextError(
      Effect.try({
        try: () =>
          buildHarnessResources({
            api: config.api,
            app: config.app,
            baseDatabaseUrl,
            databasePrefix: config.postgres.databasePrefix,
            email: config.email,
            stateDir,
            studio: config.studio,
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
)

const resolveRepoRootEffect = Effect.fn("harness.context.resolveRepoRoot")((cwd: string) =>
  Effect.sync(() => {
    try {
      return execFileSync("git", ["rev-parse", "--show-toplevel"], {
        cwd,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }).trim()
    } catch {
      return path.resolve(cwd)
    }
  })
)

const readGitBranchEffect = Effect.fn("harness.context.readGitBranch")((cwd: string) =>
  Effect.sync(() => {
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
  })
)

function mapContextError<A, E>(
  effect: Effect.Effect<A, E>
): Effect.Effect<A, HarnessContextResolveError> {
  return Effect.mapError(effect, (cause) => new HarnessContextResolveError({ cause }))
}

const readRootLocalOverlayEnvEffect = Effect.fn("harness.context.readRootLocalOverlayEnv")(
  (
    filePath: string,
    config: Pick<ResolvedHarnessConfig, "postgres" | "workspace">
  ): Effect.Effect<
    {
      ignoredKeys: string[]
      values: EnvRecord
    },
    HarnessFileSystemError
  > =>
    Effect.try({
      try: () => readRootLocalOverlayEnv(filePath, config),
      catch: (cause) =>
        new HarnessFileSystemError({
          cause,
          operation: "Reading root harness .env.local overlay",
        }),
    })
)

function readRootLocalOverlayEnv(
  filePath: string,
  config: Pick<ResolvedHarnessConfig, "postgres" | "workspace">
): {
  ignoredKeys: string[]
  values: EnvRecord
} {
  if (!fs.existsSync(filePath)) {
    return {
      ignoredKeys: [],
      values: {},
    }
  }

  const env = parseEnvFile(fs.readFileSync(filePath, "utf8"))
  const allowedKeys = new Set([config.postgres.baseUrlEnvVar, config.workspace.envVar])
  const ignoredKeys = Object.keys(env)
    .filter((key) => !allowedKeys.has(key))
    .sort()
  const values = Object.fromEntries(
    Object.entries(env).filter(([key]) => allowedKeys.has(key))
  ) as EnvRecord

  return {
    ignoredKeys,
    values,
  }
}
