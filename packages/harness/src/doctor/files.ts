import fs from "node:fs"

import { type HarnessContext } from "../context.js"
import { parseEnvFile, redactUrl } from "../env.js"
import { REQUIRED_RUNTIME_ENV_KEYS, createHarnessRuntimeEnv } from "../runtime-env.js"
import { type HarnessDoctorReport } from "./types.js"

export function inspectRuntimeFiles(context: HarnessContext): HarnessDoctorReport["files"] {
  return {
    browserProfile: fs.existsSync(context.paths.browserProfile),
    resolvedEnv: fs.existsSync(context.paths.resolvedEnv),
    workspaceEnv: fs.existsSync(context.paths.workspaceEnv),
    workspaceJson: fs.existsSync(context.paths.workspaceJson),
  }
}

export function inspectLocalEnv(context: HarnessContext): HarnessDoctorReport["localEnv"] {
  return {
    ignoredKeys: context.env.ignoredLocalKeys,
    loadedKeys: Object.keys(context.env.local).sort(),
    sourcePath: context.paths.localOverlay,
  }
}

export function inspectRuntimeEnv(context: HarnessContext): HarnessDoctorReport["runtimeEnv"] {
  if (!fs.existsSync(context.paths.resolvedEnv)) {
    return {
      error: `Resolved env is missing at ${context.paths.resolvedEnv}.`,
      exists: false,
      mismatchedKeys: [],
      missingKeys: [...REQUIRED_RUNTIME_ENV_KEYS],
      valid: false,
    }
  }

  const env = parseEnvFile(fs.readFileSync(context.paths.resolvedEnv, "utf8"))
  const missingKeys = REQUIRED_RUNTIME_ENV_KEYS.filter((key) => !env[key])
  const mismatchedKeys = REQUIRED_RUNTIME_ENV_KEYS.filter(
    (key) => env[key] !== context.env.resolved[key]
  )

  try {
    createHarnessRuntimeEnv(env)

    return {
      error: null,
      exists: true,
      mismatchedKeys,
      missingKeys,
      valid: missingKeys.length === 0,
    }
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : String(error),
      exists: true,
      mismatchedKeys,
      missingKeys,
      valid: false,
    }
  }
}

export function inspectWorkspaceManifest(context: HarnessContext): HarnessDoctorReport["manifest"] {
  if (!fs.existsSync(context.paths.workspaceJson)) {
    return {
      error: `Workspace manifest is missing at ${context.paths.workspaceJson}.`,
      exists: false,
      matchesCurrentContext: false,
      mismatchedKeys: [],
      validJson: false,
    }
  }

  try {
    const manifest = JSON.parse(fs.readFileSync(context.paths.workspaceJson, "utf8")) as unknown
    const expected = {
      "env.ignoredLocalKeys": context.env.ignoredLocalKeys,
      "paths.browserProfile": context.paths.browserProfile,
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
      "resources.studioDirectUrl": context.resources.studioDirectUrl,
      "resources.studioServiceName": context.resources.studioServiceName,
      "resources.studioUrl": context.resources.studioUrl,
      "workspace.gitBranch": context.workspace.gitBranch ?? null,
      "workspace.slug": context.workspace.slug,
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
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : String(error),
      exists: true,
      matchesCurrentContext: false,
      mismatchedKeys: [],
      validJson: false,
    }
  }
}

function getJsonPath(value: unknown, path: string): unknown {
  return path.split(".").reduce<unknown>((current, segment) => {
    if (typeof current !== "object" || current === null) {
      return undefined
    }

    return (current as Record<string, unknown>)[segment]
  }, value)
}

function jsonValuesEqual(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right)
}
