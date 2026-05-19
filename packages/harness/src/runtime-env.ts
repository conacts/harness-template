import fs from "node:fs"

import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

import { type HarnessContext } from "./context.js"
import { type EnvRecord, parseEnvFile } from "./env.js"

export const REQUIRED_RUNTIME_ENV_KEYS = [
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "DATABASE_URL",
  "HARNESS_API_PORT",
  "HARNESS_API_SERVICE_NAME",
  "HARNESS_API_URL",
  "HARNESS_APP_PORT",
  "HARNESS_APP_SERVICE_NAME",
  "HARNESS_APP_URL",
  "HARNESS_BROWSER_PROFILE",
  "HARNESS_DATABASE_NAME",
  "HARNESS_STATE_DIR",
  "HARNESS_WORKSPACE",
  "PORT",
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
  .refine(
    (value) =>
      value.startsWith("postgres://") || value.startsWith("postgresql://"),
    {
      message: "Expected a Postgres connection string.",
    }
  )

export function createHarnessRuntimeEnv(runtimeEnv: EnvRecord) {
  return createEnv({
    server: {
      BETTER_AUTH_SECRET: z.string().min(32),
      BETTER_AUTH_URL: z.string().url(),
      DATABASE_URL: postgresUrlSchema,
      HARNESS_API_PORT: portSchema,
      HARNESS_API_SERVICE_NAME: z.string().min(1),
      HARNESS_API_URL: z.string().url(),
      HARNESS_APP_PORT: portSchema,
      HARNESS_APP_SERVICE_NAME: z.string().min(1),
      HARNESS_APP_URL: z.string().url(),
      HARNESS_BROWSER_PROFILE: z.string().min(1),
      HARNESS_DATABASE_NAME: z.string().min(1),
      HARNESS_STATE_DIR: z.string().min(1),
      HARNESS_WORKSPACE: z.string().min(1),
      PORT: portSchema,
    },
    runtimeEnvStrict: {
      BETTER_AUTH_SECRET: runtimeEnv.BETTER_AUTH_SECRET,
      BETTER_AUTH_URL: runtimeEnv.BETTER_AUTH_URL,
      DATABASE_URL: runtimeEnv.DATABASE_URL,
      HARNESS_API_PORT: runtimeEnv.HARNESS_API_PORT,
      HARNESS_API_SERVICE_NAME: runtimeEnv.HARNESS_API_SERVICE_NAME,
      HARNESS_API_URL: runtimeEnv.HARNESS_API_URL,
      HARNESS_APP_PORT: runtimeEnv.HARNESS_APP_PORT,
      HARNESS_APP_SERVICE_NAME: runtimeEnv.HARNESS_APP_SERVICE_NAME,
      HARNESS_APP_URL: runtimeEnv.HARNESS_APP_URL,
      HARNESS_BROWSER_PROFILE: runtimeEnv.HARNESS_BROWSER_PROFILE,
      HARNESS_DATABASE_NAME: runtimeEnv.HARNESS_DATABASE_NAME,
      HARNESS_STATE_DIR: runtimeEnv.HARNESS_STATE_DIR,
      HARNESS_WORKSPACE: runtimeEnv.HARNESS_WORKSPACE,
      PORT: runtimeEnv.PORT,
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
