import {
  isVercelRuntime,
  resolveRelatedProjectUrl,
  resolveVercelSelfUrl,
} from "@repo/deployment/vercel"
import { createFeatureFlagsEnv } from "@repo/feature-flags/keys"
import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

export type ApiEnvInput = {
  readonly BETTER_AUTH_SECRET?: string
  readonly BETTER_AUTH_URL?: string
  readonly CRON_SECRET?: string
  readonly DATABASE_URL?: string
  readonly FLAGS_SECRET?: string
  readonly HARNESS_API_DIRECT_URL?: string
  readonly HARNESS_API_HOST?: string
  readonly HARNESS_API_PORT?: string
  readonly HARNESS_API_SERVICE_NAME?: string
  readonly HARNESS_API_URL?: string
  readonly HARNESS_WORKSPACE?: string
  readonly HOST?: string
  readonly NEXT_PUBLIC_API_URL?: string
  readonly NEXT_PUBLIC_APP_URL?: string
  readonly NEXT_PUBLIC_WEB_URL?: string
  readonly NODE_ENV?: string
  readonly PORT?: string
  readonly VERCEL?: string
  readonly VERCEL_APP_PROJECT_NAME?: string
  readonly VERCEL_ENV?: string
  readonly VERCEL_RELATED_PROJECTS?: string
  readonly VERCEL_URL?: string
  readonly VERCEL_WEB_PROJECT_NAME?: string
  readonly WORKFLOW_RUNTIME_ENABLED?: string
}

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

export function createApiEnv(runtimeEnv: ApiEnvInput) {
  const isDeploymentRuntime = isVercelRuntime(runtimeEnv)
  const localOnly = <Schema extends z.ZodType>(schema: Schema) =>
    isDeploymentRuntime ? schema.optional() : schema
  const setupHint = isDeploymentRuntime
    ? "Check the harness-template-api Vercel project env vars and related project settings for this deployment target."
    : "Run `pnpm runtime:setup` before API build or dev commands."

  const apiUrl = resolveVercelSelfUrl({
    env: runtimeEnv,
    fallbackUrl: runtimeEnv.NEXT_PUBLIC_API_URL ?? runtimeEnv.BETTER_AUTH_URL,
  })
  const appUrl = resolveRelatedProjectUrl({
    fallbackUrl: runtimeEnv.NEXT_PUBLIC_APP_URL ?? runtimeEnv.NEXT_PUBLIC_WEB_URL,
    projectName: runtimeEnv.VERCEL_APP_PROJECT_NAME ?? "harness-template-app",
    vercelEnv: runtimeEnv.VERCEL_ENV,
  })
  const webUrl = resolveRelatedProjectUrl({
    fallbackUrl: runtimeEnv.NEXT_PUBLIC_WEB_URL,
    projectName: runtimeEnv.VERCEL_WEB_PROJECT_NAME ?? "harness-template-web",
    vercelEnv: runtimeEnv.VERCEL_ENV,
  })

  const env = createEnv({
    extends: [createFeatureFlagsEnv({ FLAGS_SECRET: runtimeEnv.FLAGS_SECRET })],
    server: {
      BETTER_AUTH_SECRET: z.string().min(32),
      BETTER_AUTH_URL: z.url(),
      CRON_SECRET: z.string().min(32).optional(),
      DATABASE_URL: postgresUrlSchema,
      HARNESS_API_DIRECT_URL: localOnly(z.url()),
      HARNESS_API_HOST: localOnly(z.string().min(1)),
      HARNESS_API_PORT: localOnly(portSchema),
      HARNESS_API_SERVICE_NAME: localOnly(z.string().min(1)),
      HARNESS_API_URL: localOnly(z.url()),
      HARNESS_WORKSPACE: localOnly(z.string().min(1)),
      HOST: z.string().min(1).optional(),
      NEXT_PUBLIC_API_URL: z.url(),
      NEXT_PUBLIC_APP_URL: z.url(),
      NEXT_PUBLIC_WEB_URL: z.url(),
      NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
      PORT: portSchema.optional(),
      WORKFLOW_RUNTIME_ENABLED: z.enum(["1"]).optional(),
    },
    runtimeEnvStrict: {
      BETTER_AUTH_SECRET: runtimeEnv.BETTER_AUTH_SECRET,
      BETTER_AUTH_URL: runtimeEnv.BETTER_AUTH_URL ?? apiUrl,
      CRON_SECRET: runtimeEnv.CRON_SECRET,
      DATABASE_URL: runtimeEnv.DATABASE_URL,
      HARNESS_API_DIRECT_URL: runtimeEnv.HARNESS_API_DIRECT_URL,
      HARNESS_API_HOST: runtimeEnv.HARNESS_API_HOST,
      HARNESS_API_PORT: runtimeEnv.HARNESS_API_PORT,
      HARNESS_API_SERVICE_NAME: runtimeEnv.HARNESS_API_SERVICE_NAME,
      HARNESS_API_URL: runtimeEnv.HARNESS_API_URL,
      HARNESS_WORKSPACE: runtimeEnv.HARNESS_WORKSPACE,
      HOST: runtimeEnv.HOST,
      NEXT_PUBLIC_API_URL: apiUrl,
      NEXT_PUBLIC_APP_URL: appUrl,
      NEXT_PUBLIC_WEB_URL: webUrl,
      NODE_ENV: runtimeEnv.NODE_ENV,
      PORT: runtimeEnv.PORT,
      WORKFLOW_RUNTIME_ENABLED: runtimeEnv.WORKFLOW_RUNTIME_ENABLED,
    },
    emptyStringAsUndefined: true,
    onValidationError: (issues) => {
      throw new Error(
        [
          "Invalid API environment.",
          setupHint,
          ...issues.map((issue) => {
            const path = issue.path?.join(".") || "environment"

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
        isDeploymentRuntime
          ? "In the API Vercel project, keep both values on the same origin or omit both so the app uses VERCEL_URL."
          : "Regenerate local harness env with `pnpm runtime:setup`.",
      ].join("\n")
    )
  }

  return env
}
