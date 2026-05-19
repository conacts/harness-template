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

export function writeHarnessRuntimeFiles(context: HarnessContext): HarnessSetupResult {
  fs.mkdirSync(context.paths.stateDir, { recursive: true })
  fs.mkdirSync(context.paths.browserProfile, { recursive: true })
  fs.mkdirSync(path.dirname(context.paths.resolvedEnv), { recursive: true })

  fs.writeFileSync(context.paths.resolvedEnv, stringifyEnvFile(context.env.resolved))
  fs.writeFileSync(
    context.paths.workspaceEnv,
    stringifyEnvFile({
      BETTER_AUTH_SECRET: context.resources.betterAuthSecret,
      BETTER_AUTH_URL: context.resources.betterAuthUrl,
      HARNESS_API_DIRECT_URL: context.resources.apiDirectUrl,
      HARNESS_API_HOST: context.resources.apiHost,
      HARNESS_API_PORT: String(context.resources.apiPort),
      HARNESS_API_SERVICE_NAME: context.resources.apiServiceName,
      HARNESS_API_URL: context.resources.apiUrl,
      HARNESS_APP_DIRECT_URL: context.resources.appDirectUrl,
      HARNESS_APP_HOST: context.resources.appHost,
      HARNESS_APP_PORT: String(context.resources.appPort),
      HARNESS_APP_SERVICE_NAME: context.resources.appServiceName,
      HARNESS_APP_URL: context.resources.appUrl,
      HARNESS_BROWSER_PROFILE: context.resources.browserProfilePath,
      HARNESS_DATABASE_NAME: context.resources.databaseName,
      HARNESS_EMAIL_DIRECT_URL: context.resources.emailDirectUrl,
      HARNESS_EMAIL_HOST: context.resources.emailHost,
      HARNESS_EMAIL_PORT: String(context.resources.emailPort),
      HARNESS_EMAIL_SERVICE_NAME: context.resources.emailServiceName,
      HARNESS_EMAIL_URL: context.resources.emailUrl,
      HARNESS_STUDIO_DIRECT_URL: context.resources.studioDirectUrl,
      HARNESS_STUDIO_HOST: context.resources.studioHost,
      HARNESS_STUDIO_PORT: String(context.resources.studioPort),
      HARNESS_STUDIO_SERVICE_NAME: context.resources.studioServiceName,
      HARNESS_STUDIO_URL: context.resources.studioUrl,
      HARNESS_STATE_DIR: context.paths.stateDir,
      HARNESS_WORKSPACE: context.workspace.slug,
      NEXT_PUBLIC_API_URL: context.resources.apiUrl,
      NEXT_PUBLIC_WEB_URL: context.resources.appUrl,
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
