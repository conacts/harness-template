import fs from "node:fs"
import path from "node:path"

import { type Result as ResultType } from "better-result"
import { Effect } from "effect"

import { type HarnessContext } from "./context.js"
import { redactUrl, stringifyEnvFile } from "./env.js"
import { HarnessFileSystemError, type HarnessSetupError } from "./errors.js"
import { runSyncEffectAsResult, runSyncEffectOrThrow } from "./internal/effect-result.js"
import { createHarnessWorkspaceEnvRecord } from "./runtime-env.js"

export type HarnessSetupResult = {
  ignoredLocalEnvKeys: string[]
  paths: {
    browserProfile: string
    resolvedEnv: string
    workspaceEnv: string
    workspaceJson: string
  }
  workspace: {
    apiDirectUrl: string
    apiUrl: string
    appDirectUrl: string
    appUrl: string
    databaseName: string
    databaseUrl: string
    emailDirectUrl: string
    emailUrl: string
    slug: string
    studioDirectUrl: string
    studioUrl: string
  }
}

export type HarnessSetupOperationResult = ResultType<HarnessSetupResult, HarnessSetupError>

export type HarnessSetupEffect = Effect.Effect<HarnessSetupResult, HarnessSetupError>

export const writeHarnessRuntimeFilesEffect = Effect.fn("harness.setup.writeRuntimeFiles")(
  function* (context: HarnessContext) {
    return yield* Effect.try({
      try: () => writeHarnessRuntimeFilesUnchecked(context),
      catch: (cause) =>
        new HarnessFileSystemError({
          cause,
          operation: "Writing harness runtime files",
        }),
    })
  }
)

export function writeHarnessRuntimeFiles(context: HarnessContext): HarnessSetupOperationResult {
  return runSyncEffectAsResult(writeHarnessRuntimeFilesEffect(context))
}

export function writeHarnessRuntimeFilesOrThrow(context: HarnessContext): HarnessSetupResult {
  return runSyncEffectOrThrow(writeHarnessRuntimeFilesEffect(context))
}

function writeHarnessRuntimeFilesUnchecked(context: HarnessContext): HarnessSetupResult {
  fs.mkdirSync(context.paths.stateDir, { recursive: true })
  fs.mkdirSync(context.paths.browserProfile, { recursive: true })
  fs.mkdirSync(path.dirname(context.paths.resolvedEnv), { recursive: true })

  fs.writeFileSync(context.paths.resolvedEnv, stringifyEnvFile(context.env.resolved))
  fs.writeFileSync(
    context.paths.workspaceEnv,
    stringifyEnvFile(
      createHarnessWorkspaceEnvRecord({
        resources: context.resources,
        stateDir: context.paths.stateDir,
        workspaceSlug: context.workspace.slug,
      })
    )
  )
  fs.writeFileSync(
    context.paths.workspaceJson,
    `${JSON.stringify(
      {
        workspace: {
          slug: context.workspace.slug,
          gitBranch: context.workspace.gitBranch ?? null,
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
          studioDirectUrl: context.resources.studioDirectUrl,
          studioHost: context.resources.studioHost,
          studioPort: context.resources.studioPort,
          studioServiceName: context.resources.studioServiceName,
          studioUrl: context.resources.studioUrl,
        },
        env: {
          ignoredLocalKeys: context.env.ignoredLocalKeys,
        },
        paths: context.paths,
      },
      null,
      2
    )}\n`
  )

  return {
    ignoredLocalEnvKeys: context.env.ignoredLocalKeys,
    paths: {
      browserProfile: context.paths.browserProfile,
      resolvedEnv: context.paths.resolvedEnv,
      workspaceEnv: context.paths.workspaceEnv,
      workspaceJson: context.paths.workspaceJson,
    },
    workspace: {
      apiDirectUrl: context.resources.apiDirectUrl,
      apiUrl: context.resources.apiUrl,
      appDirectUrl: context.resources.appDirectUrl,
      appUrl: context.resources.appUrl,
      databaseName: context.resources.databaseName,
      databaseUrl: redactUrl(context.resources.databaseUrl),
      emailDirectUrl: context.resources.emailDirectUrl,
      emailUrl: context.resources.emailUrl,
      slug: context.workspace.slug,
      studioDirectUrl: context.resources.studioDirectUrl,
      studioUrl: context.resources.studioUrl,
    },
  }
}
