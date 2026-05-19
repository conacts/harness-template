import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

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

const postHogApiKeySchema = z.string().startsWith("phx_", {
  message: "Expected a PostHog personal API key starting with phx_.",
})

export const env = createEnv({
  server: {
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: z.string().url(),
    DATABASE_URL: postgresUrlSchema,
    HARNESS_API_DIRECT_URL: z.string().url(),
    HARNESS_API_HOST: z.string().min(1),
    HARNESS_API_PORT: portSchema,
    HARNESS_API_SERVICE_NAME: z.string().min(1),
    HARNESS_API_URL: z.string().url(),
    HARNESS_WORKSPACE: z.string().min(1),
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    POSTHOG_API_KEY: postHogApiKeySchema.optional(),
    PORT: portSchema.optional(),
  },
  runtimeEnvStrict: {
    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
    DATABASE_URL: process.env.DATABASE_URL,
    HARNESS_API_DIRECT_URL: process.env.HARNESS_API_DIRECT_URL,
    HARNESS_API_HOST: process.env.HARNESS_API_HOST,
    HARNESS_API_PORT: process.env.HARNESS_API_PORT,
    HARNESS_API_SERVICE_NAME: process.env.HARNESS_API_SERVICE_NAME,
    HARNESS_API_URL: process.env.HARNESS_API_URL,
    HARNESS_WORKSPACE: process.env.HARNESS_WORKSPACE,
    NODE_ENV: process.env.NODE_ENV,
    POSTHOG_API_KEY: process.env.POSTHOG_API_KEY,
    PORT: process.env.PORT,
  },
  emptyStringAsUndefined: true,
  onValidationError: (issues) => {
    throw new Error(
      [
        "Invalid API environment.",
        "Run `pnpm runtime:setup` before API build or dev commands.",
        ...issues.map((issue) => {
          const path = issue.path?.join(".") || "environment"

          return `- ${path}: ${issue.message}`
        }),
      ].join("\n")
    )
  },
})
