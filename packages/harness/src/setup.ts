import path from "node:path"

import { Effect } from "effect"

import type { HarnessContext } from "./context.js"
import { redactUrl, stringifyEnvFile } from "./env.js"
import type { HarnessSetupError } from "./errors.js"
import { runSyncEffectOrThrow } from "./internal/effect-runtime.js"
import { HarnessFileSystem, provideHarnessPlatform } from "./platform.js"
import { createHarnessWorkspaceEnvRecord } from "./runtime-env.js"

export type HarnessSetupResult = {
  ignoredLocalEnvKeys: string[]
  paths: {
    browserProfile: string
    resourceLease: string
    resourceRegistry: string
    resolvedEnv: string
    workspaceEnv: string
    workspaceJson: string
  }
  warnings: string[]
  workspace: {
    apiDirectUrl: string
    apiUrl: string
    appDirectUrl: string
    appUrl: string
    databaseName: string
    databaseUrl: string
    emailDirectUrl: string
    emailUrl: string
    portlessProxyPort: number
    portlessProtocol: "http" | "https"
    portlessStateDir: string
    resourceLeaseId: string
    slug: string
    source: "explicit" | "implicit"
    studioBridgeDirectUrl: string
    studioDrizzleUrl: string
    studioDirectUrl: string
    studioUrl: string
    webDirectUrl: string
    webUrl: string
  }
}

export type HarnessSetupEffect = Effect.Effect<HarnessSetupResult, HarnessSetupError>

export const writeHarnessRuntimeFilesEffect = Effect.fn("harness.setup.writeRuntimeFiles")(
  function* (context: HarnessContext) {
    return yield* provideHarnessPlatform(writeHarnessRuntimeFilesProgram(context))
  }
)

export function writeHarnessRuntimeFilesOrThrow(context: HarnessContext): HarnessSetupResult {
  return runSyncEffectOrThrow(writeHarnessRuntimeFilesEffect(context))
}

const writeHarnessRuntimeFilesProgram = Effect.fn("harness.setup.writeRuntimeFiles.program")(
  function* (context: HarnessContext) {
    const fs = yield* HarnessFileSystem

    yield* fs.makePrivateDirectory(context.paths.stateDir, {
      operation: "Creating harness state directory",
      secureRootDirectory: context.repoRoot,
    })
    yield* fs.makePrivateDirectory(context.paths.privateDir, {
      operation: "Creating private harness state directory",
      secureRootDirectory: context.repoRoot,
    })
    yield* fs.makePrivateDirectory(context.resources.portlessStateDir, {
      operation: "Creating isolated Portless state directory",
      secureRootDirectory: context.repoRoot,
    })
    yield* fs.repairPrivateFile(context.paths.privateSeed, {
      operation: "Securing private harness worktree seed",
      secureRootDirectory: context.repoRoot,
    })
    yield* fs.repairPrivateFile(context.paths.resourceLease, {
      operation: "Securing private harness resource lease",
      secureRootDirectory: context.repoRoot,
    })
    if (context.paths.resourceRegistryScope === "private") {
      yield* fs.repairPrivateFile(context.paths.resourceRegistry, {
        operation: "Securing machine-local harness resource registry",
      })
    }
    yield* fs.makePrivateDirectory(path.dirname(context.paths.browserProfile), {
      operation: "Creating harness browser state directory",
      secureRootDirectory: context.repoRoot,
    })
    yield* fs.makePrivateDirectory(context.paths.browserProfile, {
      operation: "Creating harness browser profile directory",
      secureRootDirectory: context.repoRoot,
    })
    yield* fs.makePrivateDirectory(path.dirname(context.paths.resolvedEnv), {
      operation: "Creating harness resolved env directory",
      secureRootDirectory: context.repoRoot,
    })

    yield* fs.writePrivateTextAtomic(
      context.paths.resolvedEnv,
      stringifyEnvFile(context.env.resolved),
      {
        operation: "Writing harness resolved env",
        secureRootDirectory: context.repoRoot,
      }
    )
    yield* fs.writePrivateTextAtomic(
      context.paths.workspaceEnv,
      stringifyEnvFile(
        createHarnessWorkspaceEnvRecord({
          resources: context.resources,
          stateDir: context.paths.stateDir,
          workspaceSlug: context.workspace.slug,
        })
      ),
      {
        operation: "Writing harness workspace env",
        secureRootDirectory: context.repoRoot,
      }
    )

    yield* fs.writePrivateTextAtomic(
      context.paths.workspaceJson,
      `${stringifyWorkspaceManifest(context)}\n`,
      {
        operation: "Writing harness workspace manifest",
        secureRootDirectory: context.repoRoot,
      }
    )

    return createHarnessSetupResult(context)
  }
)

function stringifyWorkspaceManifest(context: HarnessContext): string {
  return JSON.stringify(
    {
      workspace: {
        slug: context.workspace.slug,
        source: context.workspace.source,
        resourceLeaseId: context.resourceLease.id,
        gitBranch: context.workspace.gitBranch ?? null,
        diagnostics: context.workspace.diagnostics,
      },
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
        betterAuthSecret: "redacted",
        betterAuthUrl: context.resources.betterAuthUrl,
        browserProfilePath: context.resources.browserProfilePath,
        databaseName: context.resources.databaseName,
        databaseUrl: redactUrl(context.resources.databaseUrl),
        emailDirectUrl: context.resources.emailDirectUrl,
        emailHost: context.resources.emailHost,
        emailPort: context.resources.emailPort,
        emailServiceName: context.resources.emailServiceName,
        emailUrl: context.resources.emailUrl,
        ingressRateLimitIdentitySecret: "redacted",
        portlessProxyPort: context.resources.portlessProxyPort,
        portlessProtocol: context.resources.portlessProtocol,
        portlessStateDir: context.resources.portlessStateDir,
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
      env: {
        ignoredLocalKeys: context.env.ignoredLocalKeys,
      },
      paths: context.paths,
    },
    null,
    2
  )
}

function createHarnessSetupResult(context: HarnessContext): HarnessSetupResult {
  return {
    ignoredLocalEnvKeys: context.env.ignoredLocalKeys,
    paths: {
      browserProfile: context.paths.browserProfile,
      resourceLease: context.paths.resourceLease,
      resourceRegistry: context.paths.resourceRegistry,
      resolvedEnv: context.paths.resolvedEnv,
      workspaceEnv: context.paths.workspaceEnv,
      workspaceJson: context.paths.workspaceJson,
    },
    warnings: createHarnessSetupWarnings(context),
    workspace: {
      apiDirectUrl: context.resources.apiDirectUrl,
      apiUrl: context.resources.apiUrl,
      appDirectUrl: context.resources.appDirectUrl,
      appUrl: context.resources.appUrl,
      databaseName: context.resources.databaseName,
      databaseUrl: redactUrl(context.resources.databaseUrl),
      emailDirectUrl: context.resources.emailDirectUrl,
      emailUrl: context.resources.emailUrl,
      portlessProxyPort: context.resources.portlessProxyPort,
      portlessProtocol: context.resources.portlessProtocol,
      portlessStateDir: context.resources.portlessStateDir,
      resourceLeaseId: context.resourceLease.id,
      slug: context.workspace.slug,
      source: context.workspace.source,
      studioBridgeDirectUrl: context.resources.studioBridgeDirectUrl,
      studioDrizzleUrl: context.resources.studioDrizzleUrl,
      studioDirectUrl: context.resources.studioDirectUrl,
      studioUrl: context.resources.studioUrl,
      webDirectUrl: context.resources.webDirectUrl,
      webUrl: context.resources.webUrl,
    },
  }
}

function createHarnessSetupWarnings(context: HarnessContext): string[] {
  if (context.env.localOverlayExists || context.postgres.baseDatabaseUrlSource !== "default") {
    return []
  }

  return [
    [
      `No root .env.local was loaded from ${context.paths.localOverlay}.`,
      `Using the built-in ${context.config.postgres.baseUrlEnvVar} default: ${redactUrl(
        context.config.postgres.defaultBaseUrl
      )}.`,
      `If local Postgres runs on another host or port, run pnpm harness bootstrap-env and update ${context.config.postgres.baseUrlEnvVar} in root .env.local.`,
    ].join(" "),
  ]
}
