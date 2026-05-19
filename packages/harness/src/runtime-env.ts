import fs from "node:fs"

import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

import { type HarnessContext } from "./context.js"
import { type EnvRecord, parseEnvFile } from "./env.js"

export const REQUIRED_RUNTIME_ENV_KEYS = [
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "DATABASE_URL",
  "HARNESS_API_DIRECT_URL",
  "HARNESS_API_HOST",
  "HARNESS_API_PORT",
  "HARNESS_API_SERVICE_NAME",
  "HARNESS_API_URL",
  "HARNESS_APP_DIRECT_URL",
  "HARNESS_APP_HOST",
  "HARNESS_APP_PORT",
  "HARNESS_APP_SERVICE_NAME",
  "HARNESS_APP_URL",
  "HARNESS_BROWSER_PROFILE",
  "HARNESS_DATABASE_NAME",
  "HARNESS_EMAIL_DIRECT_URL",
  "HARNESS_EMAIL_HOST",
  "HARNESS_EMAIL_PORT",
  "HARNESS_EMAIL_SERVICE_NAME",
  "HARNESS_EMAIL_URL",
  "HARNESS_STUDIO_DIRECT_URL",
  "HARNESS_STUDIO_HOST",
  "HARNESS_STUDIO_PORT",
  "HARNESS_STUDIO_SERVICE_NAME",
  "HARNESS_STUDIO_URL",
  "HARNESS_STATE_DIR",
  "HARNESS_WORKSPACE",
  "NEXT_PUBLIC_API_URL",
  "NEXT_PUBLIC_WEB_URL",
] as const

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

export function createHarnessRuntimeEnv(runtimeEnv: EnvRecord) {
  return createEnv({
    server: {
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
    },
    runtimeEnvStrict: {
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
      HARNESS_STUDIO_DIRECT_URL: runtimeEnv.HARNESS_STUDIO_DIRECT_URL,
      HARNESS_STUDIO_HOST: runtimeEnv.HARNESS_STUDIO_HOST,
      HARNESS_STUDIO_PORT: runtimeEnv.HARNESS_STUDIO_PORT,
      HARNESS_STUDIO_SERVICE_NAME: runtimeEnv.HARNESS_STUDIO_SERVICE_NAME,
      HARNESS_STUDIO_URL: runtimeEnv.HARNESS_STUDIO_URL,
      HARNESS_STATE_DIR: runtimeEnv.HARNESS_STATE_DIR,
      HARNESS_WORKSPACE: runtimeEnv.HARNESS_WORKSPACE,
      NEXT_PUBLIC_API_URL: runtimeEnv.NEXT_PUBLIC_API_URL,
      NEXT_PUBLIC_WEB_URL: runtimeEnv.NEXT_PUBLIC_WEB_URL,
    },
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
  paths: Pick<HarnessContext["paths"], "resolvedEnv">
}): EnvRecord {
  const filePath = context.paths.resolvedEnv

  if (!fs.existsSync(filePath)) {
    throw new Error(
      [
        "Harness runtime env is missing.",
        `Expected: ${filePath}`,
        "Run `pnpm runtime:setup` before database, web, or studio commands.",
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
