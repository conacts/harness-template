import fs from "node:fs"
import path from "node:path"

import { type HarnessContext } from "./context.js"
import { redactUrl, stringifyEnvFile } from "./env.js"

export type HarnessSetupResult = {
  paths: {
    browserProfile: string
    resolvedEnv: string
    workspaceEnv: string
    workspaceJson: string
  }
  workspace: {
    apiUrl: string
    appUrl: string
    databaseName: string
    databaseUrl: string
    slug: string
  }
}

export function writeHarnessRuntimeFiles(
  context: HarnessContext
): HarnessSetupResult {
  fs.mkdirSync(context.paths.stateDir, { recursive: true })
  fs.mkdirSync(context.paths.browserProfile, { recursive: true })
  fs.mkdirSync(path.dirname(context.paths.resolvedEnv), { recursive: true })

  fs.writeFileSync(
    context.paths.resolvedEnv,
    stringifyEnvFile(context.env.resolved)
  )
  fs.writeFileSync(
    context.paths.workspaceEnv,
    stringifyEnvFile({
      BETTER_AUTH_SECRET: context.resources.betterAuthSecret,
      BETTER_AUTH_URL: context.resources.betterAuthUrl,
      HARNESS_API_PORT: String(context.resources.apiPort),
      HARNESS_API_SERVICE_NAME: context.resources.apiServiceName,
      HARNESS_API_URL: context.resources.apiUrl,
      HARNESS_APP_PORT: String(context.resources.appPort),
      HARNESS_APP_SERVICE_NAME: context.resources.appServiceName,
      HARNESS_APP_URL: context.resources.appUrl,
      HARNESS_BROWSER_PROFILE: context.resources.browserProfilePath,
      HARNESS_DATABASE_NAME: context.resources.databaseName,
      HARNESS_STATE_DIR: context.paths.stateDir,
      HARNESS_WORKSPACE: context.workspace.slug,
      PORT: String(context.resources.appPort),
    })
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
          apiPort: context.resources.apiPort,
          apiServiceName: context.resources.apiServiceName,
          apiUrl: context.resources.apiUrl,
          appPort: context.resources.appPort,
          appServiceName: context.resources.appServiceName,
          appUrl: context.resources.appUrl,
          betterAuthSecret: "redacted",
          betterAuthUrl: context.resources.betterAuthUrl,
          browserProfilePath: context.resources.browserProfilePath,
          databaseName: context.resources.databaseName,
          databaseUrl: redactUrl(context.resources.databaseUrl),
        },
        paths: context.paths,
      },
      null,
      2
    )}\n`
  )

  return {
    paths: {
      browserProfile: context.paths.browserProfile,
      resolvedEnv: context.paths.resolvedEnv,
      workspaceEnv: context.paths.workspaceEnv,
      workspaceJson: context.paths.workspaceJson,
    },
    workspace: {
      apiUrl: context.resources.apiUrl,
      appUrl: context.resources.appUrl,
      databaseName: context.resources.databaseName,
      databaseUrl: redactUrl(context.resources.databaseUrl),
      slug: context.workspace.slug,
    },
  }
}
