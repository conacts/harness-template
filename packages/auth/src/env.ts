import { createEnv } from "@t3-oss/env-core"
import { resolveRelatedProjectUrls } from "@repo/deployment/vercel"
import {
  deploymentRuntimeKinds,
  getDeploymentRuntime,
  getDeploymentRuntimeSetupHint,
} from "@repo/deployment/runtime"
import { isHttpUrl } from "@repo/deployment/url"
import { z } from "zod"

const postgresUrlSchema = z
  .url()
  .refine((value) => value.startsWith("postgres://") || value.startsWith("postgresql://"), {
    message: "DATABASE_URL must be a Postgres connection string.",
  })

const httpUrlSchema = z.url().refine(isHttpUrl, {
  message: "Expected an HTTP or HTTPS URL.",
})

export const deploymentRuntime = getDeploymentRuntime(process.env)
const setupHint = getDeploymentRuntimeSetupHint(deploymentRuntime, "auth")
const trustedAppOriginCandidates = resolveRelatedProjectUrls({
  fallbackUrl: process.env.NEXT_PUBLIC_APP_URL,
  projectName: process.env.VERCEL_APP_PROJECT_NAME ?? "harness-template-app",
  runtime: deploymentRuntime,
})
const appUrl = trustedAppOriginCandidates[0]

export const env = createEnv({
  server: {
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: httpUrlSchema,
    DATABASE_URL: postgresUrlSchema,
    DEPLOYMENT_RUNTIME: z.enum(deploymentRuntimeKinds).optional(),
    HARNESS_DATABASE_NAME: z.string().min(1).optional(),
    NEXT_PUBLIC_APP_URL: httpUrlSchema,
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  },
  runtimeEnvStrict: {
    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL,
    DATABASE_URL: process.env.DATABASE_URL,
    DEPLOYMENT_RUNTIME: process.env.DEPLOYMENT_RUNTIME,
    HARNESS_DATABASE_NAME: process.env.HARNESS_DATABASE_NAME,
    NEXT_PUBLIC_APP_URL: appUrl,
    NODE_ENV: process.env.NODE_ENV,
  },
  emptyStringAsUndefined: true,
  onValidationError: (issues) => {
    throw new Error(
      [
        "Invalid auth environment.",
        setupHint,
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
})

export const trustedAppOrigins = z.array(httpUrlSchema).min(1).parse(trustedAppOriginCandidates)
