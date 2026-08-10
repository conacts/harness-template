import { Cause, Effect } from "effect"

import type { HarnessContext } from "../context.js"
import { parseEnvFile, redactUrl } from "../env.js"
import { HarnessFileSystem } from "../platform.js"
import { REQUIRED_RUNTIME_ENV_KEYS, createHarnessRuntimeEnvEffect } from "../runtime-env.js"
import type { HarnessDoctorReport } from "./types.js"

export const inspectRuntimeFilesEffect = Effect.fn("harness.doctor.inspectRuntimeFiles")(function* (
  context: HarnessContext
) {
  const fs = yield* HarnessFileSystem

  return {
    browserProfile: yield* fs.exists(context.paths.browserProfile),
    privateSeed: yield* fs.exists(context.paths.privateSeed),
    resourceLease: yield* fs.exists(context.paths.resourceLease),
    resourceRegistry: yield* fs.exists(context.paths.resourceRegistry),
    resolvedEnv: yield* fs.exists(context.paths.resolvedEnv),
    workspaceEnv: yield* fs.exists(context.paths.workspaceEnv),
    workspaceJson: yield* fs.exists(context.paths.workspaceJson),
  }
})

function inspectLocalEnv(context: HarnessContext): HarnessDoctorReport["localEnv"] {
  return {
    exists: context.env.localOverlayExists,
    ignoredKeys: context.env.ignoredLocalKeys,
    loadedKeys: Object.keys(context.env.local).sort(),
    sourcePath: context.paths.localOverlay,
  }
}

export const inspectLocalEnvEffect = Effect.fn("harness.doctor.inspectLocalEnv")(
  (context: HarnessContext) => Effect.succeed(inspectLocalEnv(context))
)

export const inspectRuntimeEnvEffect = Effect.fn("harness.doctor.inspectRuntimeEnv")(function* (
  context: HarnessContext
) {
  const fs = yield* HarnessFileSystem

  if (!(yield* fs.exists(context.paths.resolvedEnv))) {
    return {
      error: `Resolved env is missing at ${context.paths.resolvedEnv}.`,
      exists: false,
      mismatchedKeys: [],
      missingKeys: [...REQUIRED_RUNTIME_ENV_KEYS],
      valid: false,
    }
  }

  const env = parseEnvFile(
    yield* fs.readText(context.paths.resolvedEnv, {
      operation: "Reading harness doctor runtime env",
    })
  )
  const missingKeys = REQUIRED_RUNTIME_ENV_KEYS.filter(
    (key) => env[key] === undefined || env[key].length === 0
  )
  const mismatchedKeys = REQUIRED_RUNTIME_ENV_KEYS.filter(
    (key) => env[key] !== context.env.resolved[key]
  )
  const validation = yield* Effect.exit(createHarnessRuntimeEnvEffect(env))

  if (validation._tag === "Success") {
    return {
      error: null,
      exists: true,
      mismatchedKeys,
      missingKeys,
      valid: missingKeys.length === 0,
    }
  }

  return {
    error: Cause.pretty(validation.cause),
    exists: true,
    mismatchedKeys,
    missingKeys,
    valid: false,
  }
})

export const inspectWorkspaceManifestEffect = Effect.fn("harness.doctor.inspectWorkspaceManifest")(
  function* (context: HarnessContext) {
    const fs = yield* HarnessFileSystem

    if (!(yield* fs.exists(context.paths.workspaceJson))) {
      return {
        error: `Workspace manifest is missing at ${context.paths.workspaceJson}.`,
        exists: false,
        matchesCurrentContext: false,
        mismatchedKeys: [],
        validJson: false,
      }
    }

    const contents = yield* fs.readText(context.paths.workspaceJson, {
      operation: "Reading harness workspace manifest",
    })

    return yield* Effect.sync(() => {
      try {
        return inspectWorkspaceManifestContents(context, contents)
      } catch (cause) {
        return {
          error: cause instanceof Error ? cause.message : String(cause),
          exists: true,
          matchesCurrentContext: false,
          mismatchedKeys: [],
          validJson: false,
        }
      }
    })
  }
)

function inspectWorkspaceManifestContents(
  context: HarnessContext,
  contents: string
): HarnessDoctorReport["manifest"] {
  const manifest = JSON.parse(contents) as unknown
  const expected = {
    "env.ignoredLocalKeys": context.env.ignoredLocalKeys,
    "paths.browserProfile": context.paths.browserProfile,
    "paths.privateDir": context.paths.privateDir,
    "paths.privateSeed": context.paths.privateSeed,
    "paths.resourceLease": context.paths.resourceLease,
    "paths.resourceRegistry": context.paths.resourceRegistry,
    "paths.resolvedEnv": context.paths.resolvedEnv,
    "paths.stateDir": context.paths.stateDir,
    "paths.workspaceEnv": context.paths.workspaceEnv,
    "paths.workspaceJson": context.paths.workspaceJson,
    "resources.apiDirectUrl": context.resources.apiDirectUrl,
    "resources.apiServiceName": context.resources.apiServiceName,
    "resources.apiUrl": context.resources.apiUrl,
    "resources.appDirectUrl": context.resources.appDirectUrl,
    "resources.appServiceName": context.resources.appServiceName,
    "resources.appUrl": context.resources.appUrl,
    "resources.emailDirectUrl": context.resources.emailDirectUrl,
    "resources.emailServiceName": context.resources.emailServiceName,
    "resources.emailUrl": context.resources.emailUrl,
    "resources.databaseName": context.resources.databaseName,
    "resources.databaseUrl": redactUrl(context.resources.databaseUrl),
    "resources.portlessProtocol": context.resources.portlessProtocol,
    "resources.studioBridgeDirectUrl": context.resources.studioBridgeDirectUrl,
    "resources.studioDrizzleUrl": context.resources.studioDrizzleUrl,
    "resources.studioDirectUrl": context.resources.studioDirectUrl,
    "resources.studioServiceName": context.resources.studioServiceName,
    "resources.studioUrl": context.resources.studioUrl,
    "resources.webDirectUrl": context.resources.webDirectUrl,
    "resources.webServiceName": context.resources.webServiceName,
    "resources.webUrl": context.resources.webUrl,
    "workspace.diagnostics.gitBranch.status": context.workspace.diagnostics.gitBranch.status,
    "workspace.diagnostics.gitBranch.warning": context.workspace.diagnostics.gitBranch.warning,
    "workspace.diagnostics.repoRoot.source": context.workspace.diagnostics.repoRoot.source,
    "workspace.diagnostics.repoRoot.warning": context.workspace.diagnostics.repoRoot.warning,
    "workspace.gitBranch": context.workspace.gitBranch ?? null,
    "workspace.resourceLeaseId": context.resourceLease.id,
    "workspace.slug": context.workspace.slug,
    "workspace.source": context.workspace.source,
  }
  const mismatchedKeys = Object.entries(expected)
    .filter(([key, expectedValue]) => !jsonValuesEqual(getJsonPath(manifest, key), expectedValue))
    .map(([key]) => key)

  return {
    error: null,
    exists: true,
    matchesCurrentContext: mismatchedKeys.length === 0,
    mismatchedKeys,
    validJson: true,
  }
}

function getJsonPath(value: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((current, segment) => {
    if (!isUnknownRecord(current)) {
      return undefined
    }

    return current[segment]
  }, value)
}

function isUnknownRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function jsonValuesEqual(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right)
}
