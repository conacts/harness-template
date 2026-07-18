import { createEnv } from "@t3-oss/env-core"
import { resolveRelatedProjectUrls } from "@repo/deployment/vercel"
import { z } from "zod"

const postgresUrlSchema = z
  .url()
  .refine((value) => value.startsWith("postgres://") || value.startsWith("postgresql://"), {
    message: "DATABASE_URL must be a Postgres connection string.",
  })

const trustedAppOriginCandidates = resolveRelatedProjectUrls({
  fallbackUrl: process.env.NEXT_PUBLIC_APP_URL,
  projectName: process.env.VERCEL_APP_PROJECT_NAME ?? "harness-template-app",
})
const appUrl = trustedAppOriginCandidates[0]

export const env = createEnv({
  server: {
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: z.url(),
    DATABASE_URL: postgresUrlSchema,
    NEXT_PUBLIC_APP_URL: z.url(),
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  },
  runtimeEnvStrict: {
    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
    DATABASE_URL: process.env.DATABASE_URL,
    NEXT_PUBLIC_APP_URL: appUrl,
    NODE_ENV: process.env.NODE_ENV,
  },
  emptyStringAsUndefined: true,
  onValidationError: (issues) => {
    throw new Error(
      [
        "Invalid auth environment.",
        "Run `pnpm runtime:setup` before auth-backed API commands.",
        ...issues.map((issue) => {
          const path = issue.path?.join(".") || "environment"

          return `- ${path}: ${issue.message}`
        }),
      ].join("\n")
    )
  },
})

export const trustedAppOrigins = z.array(z.url()).min(1).parse(trustedAppOriginCandidates)
