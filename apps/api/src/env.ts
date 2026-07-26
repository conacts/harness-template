import { resolveRelatedProjectUrl, resolveVercelSelfUrl } from "@repo/deployment/vercel"
import {
  deploymentRuntimeKinds,
  getDeploymentRuntime,
  getDeploymentRuntimeSetupHint,
} from "@repo/deployment/runtime"
import { isHttpUrl } from "@repo/deployment/url"
import { createFeatureFlagsEnv } from "@repo/feature-flags/keys"
import { blobReadWriteTokenSchema } from "@repo/storage"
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
  .url()
  .refine((value) => value.startsWith("postgres://") || value.startsWith("postgresql://"), {
    message: "Expected a Postgres connection string.",
  })

const httpUrlSchema = z.url().refine(isHttpUrl, {
  message: "Expected an HTTP or HTTPS URL.",
})

export const deploymentRuntime = getDeploymentRuntime(process.env)
const localOnly = <Schema extends z.ZodType>(schema: Schema) =>
  deploymentRuntime.kind === "local" ? schema : schema.optional()
const setupHint = getDeploymentRuntimeSetupHint(deploymentRuntime, "harness-template-api")

const apiUrl = resolveVercelSelfUrl({
  env: process.env,
  fallbackUrl: process.env.NEXT_PUBLIC_API_URL ?? process.env.BETTER_AUTH_URL,
  runtime: deploymentRuntime,
})
const appUrl = resolveRelatedProjectUrl({
  fallbackUrl: process.env.NEXT_PUBLIC_APP_URL ?? process.env.NEXT_PUBLIC_WEB_URL,
  projectName: process.env.VERCEL_APP_PROJECT_NAME ?? "harness-template-app",
  runtime: deploymentRuntime,
})
const webUrl = resolveRelatedProjectUrl({
  fallbackUrl: process.env.NEXT_PUBLIC_WEB_URL,
  projectName: process.env.VERCEL_WEB_PROJECT_NAME ?? "harness-template-web",
  runtime: deploymentRuntime,
})

export const env = createEnv({
  extends: [createFeatureFlagsEnv()],
  server: {
    BETTER_AUTH_SECRET: z.string().min(32),
    BETTER_AUTH_URL: httpUrlSchema,
    BLOB_READ_WRITE_TOKEN: blobReadWriteTokenSchema.optional(),
    CRON_SECRET: z.string().min(32).optional(),
    DATABASE_URL: postgresUrlSchema,
    DEPLOYMENT_RUNTIME: z.enum(deploymentRuntimeKinds).optional(),
    HARNESS_API_DIRECT_URL: localOnly(httpUrlSchema),
    HARNESS_API_HOST: localOnly(z.string().min(1)),
    HARNESS_API_PORT: localOnly(portSchema),
    HARNESS_API_SERVICE_NAME: localOnly(z.string().min(1)),
    HARNESS_API_URL: localOnly(httpUrlSchema),
    HARNESS_WORKSPACE: localOnly(z.string().min(1)),
    HOST:
      deploymentRuntime.kind === "self-hosted"
        ? z.literal("0.0.0.0", {
            error: "Self-hosted API deployments must set HOST=0.0.0.0 for container ingress.",
          })
        : z.string().min(1).optional(),
    INGRESS_RATE_LIMIT_IDENTITY_SECRET: z.string().min(32),
    NEXT_PUBLIC_API_URL: httpUrlSchema,
    NEXT_PUBLIC_APP_URL: httpUrlSchema,
    NEXT_PUBLIC_WEB_URL: httpUrlSchema,
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    PORT: portSchema.optional(),
    WORKFLOW_RUNTIME_ENABLED: z.enum(["1"]).optional(),
  },
  runtimeEnvStrict: {
    BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET,
    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL ?? apiUrl,
    BLOB_READ_WRITE_TOKEN: process.env.BLOB_READ_WRITE_TOKEN,
    CRON_SECRET: process.env.CRON_SECRET,
    DATABASE_URL: process.env.DATABASE_URL,
    DEPLOYMENT_RUNTIME: process.env.DEPLOYMENT_RUNTIME,
    HARNESS_API_DIRECT_URL: process.env.HARNESS_API_DIRECT_URL,
    HARNESS_API_HOST: process.env.HARNESS_API_HOST,
    HARNESS_API_PORT: process.env.HARNESS_API_PORT,
    HARNESS_API_SERVICE_NAME: process.env.HARNESS_API_SERVICE_NAME,
    HARNESS_API_URL: process.env.HARNESS_API_URL,
    HARNESS_WORKSPACE: process.env.HARNESS_WORKSPACE,
    HOST: process.env.HOST,
    INGRESS_RATE_LIMIT_IDENTITY_SECRET: process.env.INGRESS_RATE_LIMIT_IDENTITY_SECRET,
    NEXT_PUBLIC_API_URL: apiUrl,
    NEXT_PUBLIC_APP_URL: appUrl,
    NEXT_PUBLIC_WEB_URL: webUrl,
    NODE_ENV: process.env.NODE_ENV,
    PORT: process.env.PORT,
    WORKFLOW_RUNTIME_ENABLED: process.env.WORKFLOW_RUNTIME_ENABLED,
  },
  emptyStringAsUndefined: true,
  onValidationError: (issues) => {
    throw new Error(
      [
        "Invalid API environment.",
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

if (env.BETTER_AUTH_URL !== env.NEXT_PUBLIC_API_URL) {
  throw new Error(
    [
      "Invalid API environment.",
      "BETTER_AUTH_URL must match NEXT_PUBLIC_API_URL.",
      `BETTER_AUTH_URL=${env.BETTER_AUTH_URL}`,
      `NEXT_PUBLIC_API_URL=${env.NEXT_PUBLIC_API_URL}`,
      deploymentRuntime.kind === "vercel"
        ? "In the API Vercel project, keep both values on the same origin or omit both so the app uses VERCEL_URL."
        : deploymentRuntime.kind === "self-hosted"
          ? "In the self-hosted environment, keep both values on the same stable API origin."
          : "Regenerate local harness env with `pnpm runtime:setup`.",
    ].join("\n")
  )
}
