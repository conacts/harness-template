import fs from "node:fs"

import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

import { type EnvRecord, parseEnvFile } from "./env.js"
import { type HarnessResources } from "./resources.js"

const portSchema = z.string().refine(
  (value) => {
    const port = Number(value)

    return Number.isInteger(port) && port > 0 && port <= 65535
  },
  {
    message: "Expected a TCP port between 1 and 65535.",
  }
)

const postgresUrlSchema = z
  .string()
  .url()
  .refine((value) => value.startsWith("postgres://") || value.startsWith("postgresql://"), {
    message: "Expected a Postgres connection string.",
  })

const HARNESS_RUNTIME_ENV_SCHEMA = {
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.string().url(),
  DATABASE_URL: postgresUrlSchema,
  HARNESS_API_DIRECT_URL: z.string().url(),
  HARNESS_API_HOST: z.string().min(1),
  HARNESS_API_PORT: portSchema,
  HARNESS_API_SERVICE_NAME: z.string().min(1),
  HARNESS_API_URL: z.string().url(),
  HARNESS_APP_DIRECT_URL: z.string().url(),
  HARNESS_APP_HOST: z.string().min(1),
  HARNESS_APP_PORT: portSchema,
  HARNESS_APP_SERVICE_NAME: z.string().min(1),
  HARNESS_APP_URL: z.string().url(),
  HARNESS_BROWSER_PROFILE: z.string().min(1),
  HARNESS_DATABASE_NAME: z.string().min(1),
  HARNESS_EMAIL_DIRECT_URL: z.string().url(),
  HARNESS_EMAIL_HOST: z.string().min(1),
  HARNESS_EMAIL_PORT: portSchema,
  HARNESS_EMAIL_SERVICE_NAME: z.string().min(1),
  HARNESS_EMAIL_URL: z.string().url(),
  HARNESS_STUDIO_DIRECT_URL: z.string().url(),
  HARNESS_STUDIO_HOST: z.string().min(1),
  HARNESS_STUDIO_PORT: portSchema,
  HARNESS_STUDIO_SERVICE_NAME: z.string().min(1),
  HARNESS_STUDIO_URL: z.string().url(),
  HARNESS_STATE_DIR: z.string().min(1),
  HARNESS_WORKSPACE: z.string().min(1),
  NEXT_PUBLIC_API_URL: z.string().url(),
  NEXT_PUBLIC_WEB_URL: z.string().url(),
} as const

export type HarnessRuntimeEnvKey = keyof typeof HARNESS_RUNTIME_ENV_SCHEMA

export const REQUIRED_RUNTIME_ENV_KEYS = Object.keys(
  HARNESS_RUNTIME_ENV_SCHEMA
) as HarnessRuntimeEnvKey[]

export function createHarnessRuntimeEnvRecord(options: {
  resources: HarnessResources
  stateDir: string
  workspaceSlug: string
}): EnvRecord {
  const { resources } = options

  return {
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
    HARNESS_STATE_DIR: options.stateDir,
    HARNESS_WORKSPACE: options.workspaceSlug,
    NEXT_PUBLIC_API_URL: resources.apiUrl,
    NEXT_PUBLIC_WEB_URL: resources.appUrl,
  }
}

export function createHarnessWorkspaceEnvRecord(options: {
  resources: HarnessResources
  stateDir: string
  workspaceSlug: string
}): EnvRecord {
  const workspaceEnv = createHarnessRuntimeEnvRecord(options)

  delete workspaceEnv.DATABASE_URL

  return workspaceEnv
}

export function createHarnessRuntimeEnv(runtimeEnv: EnvRecord) {
  const runtimeEnvStrict = Object.fromEntries(
    REQUIRED_RUNTIME_ENV_KEYS.map((key) => [key, runtimeEnv[key]])
  ) as Record<HarnessRuntimeEnvKey, string | undefined>

  return createEnv<undefined, typeof HARNESS_RUNTIME_ENV_SCHEMA>({
    server: HARNESS_RUNTIME_ENV_SCHEMA,
    runtimeEnvStrict,
    emptyStringAsUndefined: true,
    onValidationError: (issues) => {
      throw new Error(
        [
          "Harness runtime env is invalid.",
          ...issues.map((issue) => {
            const path = issue.path?.join(".") || "environment"

            return `- ${path}: ${issue.message}`
          }),
        ].join("\n")
      )
    },
  })
}

export type HarnessRuntimeEnv = ReturnType<typeof createHarnessRuntimeEnv>

export function readHarnessRuntimeEnv(context: {
  paths: {
    resolvedEnv: string
  }
}): EnvRecord {
  const filePath = context.paths.resolvedEnv

  if (!fs.existsSync(filePath)) {
    throw new Error(
      [
        "Harness runtime env is missing.",
        `Expected: ${filePath}`,
        "Run `pnpm runtime:setup` before local runtime commands.",
      ].join("\n")
    )
  }

  const env = parseEnvFile(fs.readFileSync(filePath, "utf8"))
  const missingKeys = REQUIRED_RUNTIME_ENV_KEYS.filter((key) => !env[key])

  if (missingKeys.length > 0) {
    throw new Error(
      [
        "Harness runtime env is incomplete.",
        `Resolved env: ${filePath}`,
        `Missing: ${missingKeys.join(", ")}`,
        "Run `pnpm runtime:setup` to regenerate the per-worktree runtime files.",
      ].join("\n")
    )
  }

  createHarnessRuntimeEnv(env)

  return env
}
