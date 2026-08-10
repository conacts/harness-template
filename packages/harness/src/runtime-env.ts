import { createEnv } from "@t3-oss/env-core"
import { Effect } from "effect"
import { z } from "zod"

import { type EnvRecord, parseEnvFile } from "./env.js"
import {
  HarnessRuntimeEnvIncompleteError,
  HarnessRuntimeEnvInvalidError,
  HarnessRuntimeEnvMissingError,
} from "./errors.js"
import { HarnessFileSystem, provideHarnessPlatform } from "./platform.js"
import type { HarnessResources } from "./resources.js"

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
  .url()
  .refine((value) => value.startsWith("postgres://") || value.startsWith("postgresql://"), {
    message: "Expected a Postgres connection string.",
  })

const HARNESS_RUNTIME_ENV_SCHEMA = {
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
  DATABASE_URL: postgresUrlSchema,
  HARNESS_API_DIRECT_URL: z.url(),
  HARNESS_API_HOST: z.string().min(1),
  HARNESS_API_PORT: portSchema,
  HARNESS_API_SERVICE_NAME: z.string().min(1),
  HARNESS_API_URL: z.url(),
  HARNESS_APP_DIRECT_URL: z.url(),
  HARNESS_APP_HOST: z.string().min(1),
  HARNESS_APP_PORT: portSchema,
  HARNESS_APP_SERVICE_NAME: z.string().min(1),
  HARNESS_APP_URL: z.url(),
  HARNESS_BROWSER_PROFILE: z.string().min(1),
  HARNESS_DATABASE_NAME: z.string().min(1),
  HARNESS_EMAIL_DIRECT_URL: z.url(),
  HARNESS_EMAIL_HOST: z.string().min(1),
  HARNESS_EMAIL_PORT: portSchema,
  HARNESS_EMAIL_SERVICE_NAME: z.string().min(1),
  HARNESS_EMAIL_URL: z.url(),
  HARNESS_PORTLESS_PROXY_PORT: portSchema,
  PORTLESS_HTTPS: z.enum(["0", "1"]),
  PORTLESS_STATE_DIR: z.string().min(1),
  HARNESS_STUDIO_BRIDGE_DIRECT_URL: z.url(),
  HARNESS_STUDIO_BRIDGE_PORT: portSchema,
  HARNESS_STUDIO_DIRECT_URL: z.url(),
  HARNESS_STUDIO_DRIZZLE_URL: z.url(),
  HARNESS_STUDIO_HOST: z.string().min(1),
  HARNESS_STUDIO_PORT: portSchema,
  HARNESS_STUDIO_SERVICE_NAME: z.string().min(1),
  HARNESS_STUDIO_URL: z.url(),
  HARNESS_WEB_DIRECT_URL: z.url(),
  HARNESS_WEB_HOST: z.string().min(1),
  HARNESS_WEB_PORT: portSchema,
  HARNESS_WEB_SERVICE_NAME: z.string().min(1),
  HARNESS_WEB_URL: z.url(),
  HARNESS_STATE_DIR: z.string().min(1),
  HARNESS_WORKSPACE: z.string().min(1),
  INGRESS_RATE_LIMIT_IDENTITY_SECRET: z.string().min(32),
  NEXT_PUBLIC_APP_URL: z.url(),
  NEXT_PUBLIC_API_URL: z.url(),
  NEXT_PUBLIC_WEB_URL: z.url(),
} as const

export type HarnessRuntimeEnvKey = keyof typeof HARNESS_RUNTIME_ENV_SCHEMA

export const REQUIRED_RUNTIME_ENV_KEYS = z.object(HARNESS_RUNTIME_ENV_SCHEMA).keyof().options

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
    HARNESS_PORTLESS_PROXY_PORT: String(resources.portlessProxyPort),
    PORTLESS_HTTPS: resources.portlessProtocol === "https" ? "1" : "0",
    PORTLESS_STATE_DIR: resources.portlessStateDir,
    HARNESS_STUDIO_BRIDGE_DIRECT_URL: resources.studioBridgeDirectUrl,
    HARNESS_STUDIO_BRIDGE_PORT: String(resources.studioBridgePort),
    HARNESS_STUDIO_DIRECT_URL: resources.studioDirectUrl,
    HARNESS_STUDIO_DRIZZLE_URL: resources.studioDrizzleUrl,
    HARNESS_STUDIO_HOST: resources.studioHost,
    HARNESS_STUDIO_PORT: String(resources.studioPort),
    HARNESS_STUDIO_SERVICE_NAME: resources.studioServiceName,
    HARNESS_STUDIO_URL: resources.studioUrl,
    HARNESS_WEB_DIRECT_URL: resources.webDirectUrl,
    HARNESS_WEB_HOST: resources.webHost,
    HARNESS_WEB_PORT: String(resources.webPort),
    HARNESS_WEB_SERVICE_NAME: resources.webServiceName,
    HARNESS_WEB_URL: resources.webUrl,
    HARNESS_STATE_DIR: options.stateDir,
    HARNESS_WORKSPACE: options.workspaceSlug,
    INGRESS_RATE_LIMIT_IDENTITY_SECRET: resources.ingressRateLimitIdentitySecret,
    NEXT_PUBLIC_APP_URL: resources.appUrl,
    NEXT_PUBLIC_API_URL: resources.apiUrl,
    NEXT_PUBLIC_WEB_URL: resources.webUrl,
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

export const createHarnessRuntimeEnvEffect = Effect.fn("harness.runtimeEnv.create")(function* (
  runtimeEnv: EnvRecord
) {
  const runtimeEnvStrict: Record<HarnessRuntimeEnvKey, string | undefined> = {
    BETTER_AUTH_SECRET: runtimeEnv.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: runtimeEnv.BETTER_AUTH_URL,
    DATABASE_URL: runtimeEnv.DATABASE_URL,
    HARNESS_API_DIRECT_URL: runtimeEnv.HARNESS_API_DIRECT_URL,
    HARNESS_API_HOST: runtimeEnv.HARNESS_API_HOST,
    HARNESS_API_PORT: runtimeEnv.HARNESS_API_PORT,
    HARNESS_API_SERVICE_NAME: runtimeEnv.HARNESS_API_SERVICE_NAME,
    HARNESS_API_URL: runtimeEnv.HARNESS_API_URL,
    HARNESS_APP_DIRECT_URL: runtimeEnv.HARNESS_APP_DIRECT_URL,
    HARNESS_APP_HOST: runtimeEnv.HARNESS_APP_HOST,
    HARNESS_APP_PORT: runtimeEnv.HARNESS_APP_PORT,
    HARNESS_APP_SERVICE_NAME: runtimeEnv.HARNESS_APP_SERVICE_NAME,
    HARNESS_APP_URL: runtimeEnv.HARNESS_APP_URL,
    HARNESS_BROWSER_PROFILE: runtimeEnv.HARNESS_BROWSER_PROFILE,
    HARNESS_DATABASE_NAME: runtimeEnv.HARNESS_DATABASE_NAME,
    HARNESS_EMAIL_DIRECT_URL: runtimeEnv.HARNESS_EMAIL_DIRECT_URL,
    HARNESS_EMAIL_HOST: runtimeEnv.HARNESS_EMAIL_HOST,
    HARNESS_EMAIL_PORT: runtimeEnv.HARNESS_EMAIL_PORT,
    HARNESS_EMAIL_SERVICE_NAME: runtimeEnv.HARNESS_EMAIL_SERVICE_NAME,
    HARNESS_EMAIL_URL: runtimeEnv.HARNESS_EMAIL_URL,
    HARNESS_PORTLESS_PROXY_PORT: runtimeEnv.HARNESS_PORTLESS_PROXY_PORT,
    PORTLESS_HTTPS: runtimeEnv.PORTLESS_HTTPS,
    PORTLESS_STATE_DIR: runtimeEnv.PORTLESS_STATE_DIR,
    HARNESS_STATE_DIR: runtimeEnv.HARNESS_STATE_DIR,
    HARNESS_STUDIO_BRIDGE_DIRECT_URL: runtimeEnv.HARNESS_STUDIO_BRIDGE_DIRECT_URL,
    HARNESS_STUDIO_BRIDGE_PORT: runtimeEnv.HARNESS_STUDIO_BRIDGE_PORT,
    HARNESS_STUDIO_DIRECT_URL: runtimeEnv.HARNESS_STUDIO_DIRECT_URL,
    HARNESS_STUDIO_DRIZZLE_URL: runtimeEnv.HARNESS_STUDIO_DRIZZLE_URL,
    HARNESS_STUDIO_HOST: runtimeEnv.HARNESS_STUDIO_HOST,
    HARNESS_STUDIO_PORT: runtimeEnv.HARNESS_STUDIO_PORT,
    HARNESS_STUDIO_SERVICE_NAME: runtimeEnv.HARNESS_STUDIO_SERVICE_NAME,
    HARNESS_STUDIO_URL: runtimeEnv.HARNESS_STUDIO_URL,
    HARNESS_WEB_DIRECT_URL: runtimeEnv.HARNESS_WEB_DIRECT_URL,
    HARNESS_WEB_HOST: runtimeEnv.HARNESS_WEB_HOST,
    HARNESS_WEB_PORT: runtimeEnv.HARNESS_WEB_PORT,
    HARNESS_WEB_SERVICE_NAME: runtimeEnv.HARNESS_WEB_SERVICE_NAME,
    HARNESS_WEB_URL: runtimeEnv.HARNESS_WEB_URL,
    HARNESS_WORKSPACE: runtimeEnv.HARNESS_WORKSPACE,
    INGRESS_RATE_LIMIT_IDENTITY_SECRET: runtimeEnv.INGRESS_RATE_LIMIT_IDENTITY_SECRET,
    NEXT_PUBLIC_API_URL: runtimeEnv.NEXT_PUBLIC_API_URL,
    NEXT_PUBLIC_APP_URL: runtimeEnv.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_WEB_URL: runtimeEnv.NEXT_PUBLIC_WEB_URL,
  }

  return yield* Effect.try({
    try: () =>
      createEnv<undefined, typeof HARNESS_RUNTIME_ENV_SCHEMA>({
        server: HARNESS_RUNTIME_ENV_SCHEMA,
        runtimeEnvStrict,
        emptyStringAsUndefined: true,
        onValidationError: (issues) => {
          throw new Error(
            [
              "Harness runtime env is invalid.",
              ...issues.map((issue) => {
                const issuePath =
                  issue.path
                    ?.map((segment) => String(typeof segment === "object" ? segment.key : segment))
                    .join(".") ?? ""
                const path = issuePath.length > 0 ? issuePath : "environment"

                return `- ${path}: ${issue.message}`
              }),
            ].join("\n")
          )
        },
      }),
    catch: (cause) => new HarnessRuntimeEnvInvalidError({ cause }),
  })
})

export function createHarnessRuntimeEnv(runtimeEnv: EnvRecord) {
  return Effect.runSync(createHarnessRuntimeEnvEffect(runtimeEnv))
}

export type HarnessRuntimeEnv = ReturnType<typeof createHarnessRuntimeEnv>

export function readHarnessRuntimeEnv(context: {
  paths: {
    resolvedEnv: string
  }
}): EnvRecord {
  return Effect.runSync(readHarnessRuntimeEnvEffect(context))
}

export const readHarnessRuntimeEnvEffect = Effect.fn("harness.runtimeEnv.read")(
  function* (context: {
    paths: {
      resolvedEnv: string
    }
  }) {
    return yield* provideHarnessPlatform(readHarnessRuntimeEnvProgram(context))
  }
)

const readHarnessRuntimeEnvProgram = Effect.fn("harness.runtimeEnv.read.program")(
  function* (context: {
    paths: {
      resolvedEnv: string
    }
  }) {
    const fs = yield* HarnessFileSystem
    const filePath = context.paths.resolvedEnv
    const fileExists = yield* fs.exists(filePath)

    if (!fileExists) {
      return yield* Effect.fail(new HarnessRuntimeEnvMissingError({ filePath }))
    }

    const contents = yield* fs.readText(filePath, {
      operation: `Reading harness runtime env ${filePath}`,
    })
    const env = parseEnvFile(contents)
    const missingKeys = REQUIRED_RUNTIME_ENV_KEYS.filter(
      (key) => env[key] === undefined || env[key].length === 0
    )

    if (missingKeys.length > 0) {
      return yield* Effect.fail(new HarnessRuntimeEnvIncompleteError({ filePath, missingKeys }))
    }

    yield* createHarnessRuntimeEnvEffect(env)

    return env
  }
)
