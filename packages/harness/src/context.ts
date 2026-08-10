import crypto from "node:crypto"
import path from "node:path"

import { Effect } from "effect"

import { type ResolvedHarnessConfig, loadHarnessConfigEffect } from "./config.js"
import { type EnvRecord, mergeEnvRecords, parseEnvFile } from "./env.js"
import { HarnessContextResolveError } from "./errors.js"
import { HarnessFileSystem, HarnessGit, provideHarnessPlatform } from "./platform.js"
import {
  acquireHarnessResourceLeaseEffect,
  resolveDefaultHarnessResourceRegistryPath,
  type AcquireHarnessResourceLeaseOptions,
  type HarnessResourceRegistryScope,
} from "./resource-registry/index.js"
import {
  type HarnessResources,
  buildHarnessResourcePortRanges,
  buildHarnessResourcePortSeeds,
  buildHarnessResources,
} from "./resources.js"
import { createHarnessRuntimeEnvRecord } from "./runtime-env.js"
import { resolveResourceWorkspaceSlug, resolveWorkspaceIdentity } from "./workspace.js"

export const HARNESS_INTERNAL_WORKSPACE_SOURCE_ENV_VAR = "HARNESS_INTERNAL_WORKSPACE_SOURCE"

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
    privateDir: string
    privateSeed: string
    resourceLease: string
    resourceRegistry: string
    resourceRegistryScope: HarnessResourceRegistryScope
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
  resourceLease: {
    id: string
  }
  resources: HarnessResources
  workspace: {
    diagnostics: HarnessWorkspaceDiagnostics
    gitBranch?: string
    slug: string
    source: "explicit" | "implicit"
  }
}

export type HarnessContextResolveOptions = {
  cwd: string
  env?: NodeJS.ProcessEnv
  /**
   * Internal injection seam for isolated tests. Normal runtime commands share the
   * machine-local registry returned by resolveDefaultHarnessResourceRegistryPath.
   */
  resourceRegistryPath?: string
  /**
   * Internal injection seam for deterministic cross-user resource-isolation
   * tests. Production resolution derives this from the OS account.
   */
  resourceUserName?: string
}

export type HarnessResourceLeaseRequest = Omit<AcquireHarnessResourceLeaseOptions, "lockTimeoutMs">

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

export async function resolveHarnessContext(
  options: HarnessContextResolveOptions
): Promise<HarnessContext> {
  return Effect.runPromise(resolveHarnessContextEffect(options))
}

export const resolveHarnessContextEffect = Effect.fn("harness.context.resolve")(function* (
  options: HarnessContextResolveOptions
) {
  return yield* provideHarnessPlatform(resolveHarnessContextProgram(options))
})

export const resolveHarnessRepoRootEffect = Effect.fn("harness.context.resolveRepoRootOnly")(
  function* (cwd: string) {
    const resolution = yield* provideHarnessPlatform(resolveCanonicalRepoRootProgram(cwd))

    return resolution.path
  }
)

export const resolveHarnessResourceLeaseRequestEffect = Effect.fn(
  "harness.context.resolveResourceLeaseRequest"
)(function* (options: HarnessContextResolveOptions) {
  return yield* provideHarnessPlatform(resolveHarnessResourceLeaseRequestProgram(options))
})

const resolveHarnessContextProgram = Effect.fn("harness.context.resolve.program")(function* (
  options: HarnessContextResolveOptions
) {
  const repoRootResolution = yield* resolveCanonicalRepoRootProgram(options.cwd)
  const repoRoot = repoRootResolution.path
  const config = yield* mapContextError(loadHarnessConfigEffect({ cwd: repoRoot }))
  const processEnv = options.env ?? process.env
  const localOverlayPath = path.join(repoRoot, ".env.local")
  const localOverlay = yield* mapContextError(
    readRootLocalOverlayEnvEffect(localOverlayPath, config, repoRoot)
  )
  const localEnv = localOverlay.values
  const gitBranchResolution = yield* readGitBranchEffect(repoRoot)
  const workspaceIdentity = yield* resolveConfiguredWorkspaceIdentityEffect({
    config,
    localEnv,
    processEnv,
    repoRoot,
  })
  const resourceWorkspaceSlug = resolveContextResourceWorkspaceSlug(workspaceIdentity.slug, options)
  const stateDir = path.resolve(repoRoot, config.paths.stateDir)
  const privateDir = path.join(stateDir, "private")
  const privateSeedPath = path.join(privateDir, "worktree.seed")
  const resourceLeasePath = path.join(privateDir, "resource-lease.json")
  const resourceRegistryPath = path.resolve(
    options.resourceRegistryPath ?? resolveDefaultHarnessResourceRegistryPath()
  )
  const resourceRegistryScope =
    options.resourceRegistryPath === undefined ? ("host-shared" as const) : ("private" as const)
  const privateSeed = yield* mapContextError(
    readOrCreatePrivateSeedEffect(privateSeedPath, repoRoot)
  )
  const resourceLease = yield* mapContextError(
    acquireHarnessResourceLeaseEffect({
      localLeasePath: resourceLeasePath,
      portRanges: buildHarnessResourcePortRanges({
        api: config.api,
        app: config.app,
        email: config.email,
        portless: config.portless,
        studio: config.studio,
        web: config.web,
      }),
      portSeeds: buildHarnessResourcePortSeeds({
        api: config.api,
        app: config.app,
        email: config.email,
        studio: config.studio,
        web: config.web,
        workspaceSlug: resourceWorkspaceSlug,
      }),
      registryPath: resourceRegistryPath,
      registryScope: resourceRegistryScope,
      repoRoot,
      workspaceSlug: resourceWorkspaceSlug,
      workspaceSource: workspaceIdentity.source,
    })
  )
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
          leasedPorts: resourceLease.ports,
          portlessProtocol: config.portless.protocol,
          privateSeed,
          stateDir,
          studio: config.studio,
          web: config.web,
          workspaceSlug: resourceWorkspaceSlug,
        }),
      catch: (cause) => cause,
    })
  )
  const derivedEnv = createHarnessRuntimeEnvRecord({
    resources,
    stateDir,
    workspaceSlug: workspaceIdentity.slug,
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
      privateDir,
      privateSeed: privateSeedPath,
      resourceLease: resourceLeasePath,
      resourceRegistry: resourceRegistryPath,
      resourceRegistryScope,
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
    resourceLease: {
      id: resourceLease.leaseId,
    },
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
      slug: workspaceIdentity.slug,
      source: workspaceIdentity.source,
    },
  }
})

const resolveHarnessResourceLeaseRequestProgram = Effect.fn(
  "harness.context.resolveResourceLeaseRequest.program"
)(function* (options: HarnessContextResolveOptions) {
  const repoRoot = yield* resolveHarnessRepoRootProgram(options.cwd)
  const config = yield* mapContextError(loadHarnessConfigEffect({ cwd: repoRoot }))
  const processEnv = options.env ?? process.env
  const localOverlay = yield* mapContextError(
    readRootLocalOverlayEnvEffect(path.join(repoRoot, ".env.local"), config, repoRoot)
  )
  const workspaceIdentity = yield* resolveConfiguredWorkspaceIdentityEffect({
    config,
    localEnv: localOverlay.values,
    processEnv,
    repoRoot,
  })
  const resourceWorkspaceSlug = resolveContextResourceWorkspaceSlug(workspaceIdentity.slug, options)
  const stateDir = path.resolve(repoRoot, config.paths.stateDir)

  return {
    localLeasePath: path.join(stateDir, "private", "resource-lease.json"),
    portRanges: buildHarnessResourcePortRanges({
      api: config.api,
      app: config.app,
      email: config.email,
      portless: config.portless,
      studio: config.studio,
      web: config.web,
    }),
    portSeeds: buildHarnessResourcePortSeeds({
      api: config.api,
      app: config.app,
      email: config.email,
      studio: config.studio,
      web: config.web,
      workspaceSlug: resourceWorkspaceSlug,
    }),
    registryPath: path.resolve(
      options.resourceRegistryPath ?? resolveDefaultHarnessResourceRegistryPath()
    ),
    registryScope:
      options.resourceRegistryPath === undefined ? ("host-shared" as const) : ("private" as const),
    repoRoot,
    workspaceSlug: resourceWorkspaceSlug,
    workspaceSource: workspaceIdentity.source,
  } satisfies HarnessResourceLeaseRequest
})

function resolveContextResourceWorkspaceSlug(
  workspaceSlug: string,
  options: HarnessContextResolveOptions
): string {
  if (options.resourceRegistryPath !== undefined && options.resourceUserName === undefined) {
    return workspaceSlug
  }

  return resolveResourceWorkspaceSlug({
    userName: options.resourceUserName,
    workspaceSlug,
  })
}

const resolveConfiguredWorkspaceIdentityEffect = Effect.fn(
  "harness.context.resolveConfiguredWorkspaceIdentity"
)(function* (options: {
  readonly config: ResolvedHarnessConfig
  readonly localEnv: EnvRecord
  readonly processEnv: NodeJS.ProcessEnv
  readonly repoRoot: string
}) {
  return yield* mapContextError(
    Effect.try({
      try: () => {
        const processWorkspace = options.processEnv[options.config.workspace.envVar]
        const configuredOverride =
          processWorkspace ??
          options.localEnv[options.config.workspace.envVar] ??
          options.config.workspace.slug
        const implicitIdentity = resolveWorkspaceIdentity({
          canonicalRepoRoot: options.repoRoot,
          cwdBasename: path.basename(options.repoRoot),
          cwdParentBasename: path.basename(path.dirname(options.repoRoot)),
          override: undefined,
          projectName: options.config.projectName,
        })
        const inheritedSource = options.processEnv[HARNESS_INTERNAL_WORKSPACE_SOURCE_ENV_VAR]
        const inheritedImplicitIdentity =
          inheritedSource === "implicit" &&
          processWorkspace !== undefined &&
          resolveWorkspaceIdentity({
            canonicalRepoRoot: options.repoRoot,
            cwdBasename: path.basename(options.repoRoot),
            cwdParentBasename: path.basename(path.dirname(options.repoRoot)),
            override: processWorkspace,
            projectName: options.config.projectName,
          }).slug === implicitIdentity.slug

        return resolveWorkspaceIdentity({
          canonicalRepoRoot: options.repoRoot,
          cwdBasename: path.basename(options.repoRoot),
          cwdParentBasename: path.basename(path.dirname(options.repoRoot)),
          override: inheritedImplicitIdentity ? undefined : configuredOverride,
          projectName: options.config.projectName,
        })
      },
      catch: (cause) => cause,
    })
  )
})

const resolveHarnessRepoRootProgram = Effect.fn("harness.context.resolveRepoRootOnly.program")(
  function* (cwd: string) {
    const resolution = yield* resolveCanonicalRepoRootProgram(cwd)
    return resolution.path
  }
)

const resolveCanonicalRepoRootProgram = Effect.fn(
  "harness.context.resolveCanonicalRepoRoot.program"
)(function* (cwd: string) {
  const resolution = yield* resolveRepoRootEffect(cwd)
  const fileSystem = yield* HarnessFileSystem
  const canonicalPath = yield* mapContextError(
    fileSystem.realPath(resolution.path, {
      operation: "Resolving canonical harness worktree root",
    })
  )

  return {
    ...resolution,
    path: canonicalPath,
  }
})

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
  function* (
    filePath: string,
    config: Pick<ResolvedHarnessConfig, "postgres" | "workspace">,
    repoRoot: string
  ) {
    const fs = yield* HarnessFileSystem
    const fileExists = yield* fs.exists(filePath)

    if (!fileExists) {
      return {
        exists: false,
        ignoredKeys: [],
        values: {},
      }
    }

    yield* fs.repairPrivateFile(filePath, {
      operation: "Securing root harness .env.local overlay",
      secureParentDirectory: false,
      secureRootDirectory: repoRoot,
    })
    const contents = yield* fs.readText(filePath, {
      operation: "Reading root harness .env.local overlay",
    })

    return readRootLocalOverlayEnv(contents, config)
  }
)

const readOrCreatePrivateSeedEffect = Effect.fn("harness.context.readOrCreatePrivateSeed")(
  function* (filePath: string, repoRoot: string) {
    const fs = yield* HarnessFileSystem
    const contents = yield* fs.readOrCreatePrivateText(
      filePath,
      () => `${crypto.randomBytes(32).toString("hex")}\n`,
      {
        operation: "Reading or creating private harness worktree seed",
        secureRootDirectory: repoRoot,
      }
    )
    const seed = contents.trim()

    if (!/^[a-f0-9]{64}$/.test(seed)) {
      return yield* Effect.fail(
        new Error(
          `Private harness worktree seed is invalid: ${filePath}. Remove the private seed and rerun setup to rotate local secrets.`
        )
      )
    }

    return seed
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
  const values = Object.fromEntries(Object.entries(env).filter(([key]) => allowedKeys.has(key)))

  return {
    exists: true,
    ignoredKeys,
    values,
  }
}
