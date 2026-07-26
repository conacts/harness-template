import { createAnalyticsEnv } from "@repo/analytics/env"
import { resolveRelatedProjectUrl, resolveVercelSelfUrl } from "@repo/deployment/vercel"
import {
  deploymentRuntimeKinds,
  getDeploymentRuntime,
  getDeploymentRuntimeSetupHint,
} from "@repo/deployment/runtime"
import { isHttpUrl } from "@repo/deployment/url"
import { createEnv } from "@t3-oss/env-nextjs"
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

const httpUrlSchema = z.url().refine(isHttpUrl, {
  message: "Expected an HTTP or HTTPS URL.",
})

export const deploymentRuntime = getDeploymentRuntime(process.env)
const localOnly = <Schema extends z.ZodType>(schema: Schema) =>
  deploymentRuntime.kind === "local" ? schema : schema.optional()
const setupHint = getDeploymentRuntimeSetupHint(deploymentRuntime, "harness-template-app")

const apiUrl = resolveRelatedProjectUrl({
  fallbackUrl: process.env.NEXT_PUBLIC_API_URL,
  projectName: process.env.VERCEL_API_PROJECT_NAME ?? "harness-template-api",
  runtime: deploymentRuntime,
})
const appUrl = resolveVercelSelfUrl({
  env: process.env,
  fallbackUrl: process.env.NEXT_PUBLIC_APP_URL,
  runtime: deploymentRuntime,
})
const webUrl = resolveRelatedProjectUrl({
  fallbackUrl: process.env.NEXT_PUBLIC_WEB_URL,
  projectName: process.env.VERCEL_WEB_PROJECT_NAME ?? "harness-template-web",
  runtime: deploymentRuntime,
})

export const env = createEnv({
  extends: [createAnalyticsEnv()],
  server: {
    DEPLOYMENT_RUNTIME: z.enum(deploymentRuntimeKinds).optional(),
    HARNESS_API_DIRECT_URL: localOnly(httpUrlSchema),
    HARNESS_API_HOST: localOnly(z.string().min(1)),
    HARNESS_API_PORT: localOnly(portSchema),
    HARNESS_API_SERVICE_NAME: localOnly(z.string().min(1)),
    HARNESS_API_URL: localOnly(httpUrlSchema),
    HARNESS_APP_DIRECT_URL: localOnly(httpUrlSchema),
    HARNESS_APP_HOST: localOnly(z.string().min(1)),
    HARNESS_APP_PORT: localOnly(portSchema),
    HARNESS_APP_SERVICE_NAME: localOnly(z.string().min(1)),
    HARNESS_APP_URL: localOnly(httpUrlSchema),
    HARNESS_BROWSER_PROFILE: localOnly(z.string().min(1)),
    HARNESS_STATE_DIR: localOnly(z.string().min(1)),
    HARNESS_WEB_DIRECT_URL: localOnly(httpUrlSchema),
    HARNESS_WEB_HOST: localOnly(z.string().min(1)),
    HARNESS_WEB_PORT: localOnly(portSchema),
    HARNESS_WEB_SERVICE_NAME: localOnly(z.string().min(1)),
    HARNESS_WEB_URL: localOnly(httpUrlSchema),
    HARNESS_WORKSPACE: localOnly(z.string().min(1)),
    INGRESS_RATE_LIMIT_IDENTITY_SECRET: z.string().min(32),
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    PORT: portSchema.optional(),
  },
  client: {
    NEXT_PUBLIC_API_URL: httpUrlSchema,
    NEXT_PUBLIC_APP_URL: httpUrlSchema,
    NEXT_PUBLIC_WEB_URL: httpUrlSchema,
  },
  runtimeEnv: {
    DEPLOYMENT_RUNTIME: process.env.DEPLOYMENT_RUNTIME,
    HARNESS_API_DIRECT_URL: process.env.HARNESS_API_DIRECT_URL,
    HARNESS_API_HOST: process.env.HARNESS_API_HOST,
    HARNESS_API_PORT: process.env.HARNESS_API_PORT,
    HARNESS_API_SERVICE_NAME: process.env.HARNESS_API_SERVICE_NAME,
    HARNESS_API_URL: process.env.HARNESS_API_URL,
    HARNESS_APP_DIRECT_URL: process.env.HARNESS_APP_DIRECT_URL,
    HARNESS_APP_HOST: process.env.HARNESS_APP_HOST,
    HARNESS_APP_PORT: process.env.HARNESS_APP_PORT,
    HARNESS_APP_SERVICE_NAME: process.env.HARNESS_APP_SERVICE_NAME,
    HARNESS_APP_URL: process.env.HARNESS_APP_URL,
    HARNESS_BROWSER_PROFILE: process.env.HARNESS_BROWSER_PROFILE,
    HARNESS_STATE_DIR: process.env.HARNESS_STATE_DIR,
    HARNESS_WEB_DIRECT_URL: process.env.HARNESS_WEB_DIRECT_URL,
    HARNESS_WEB_HOST: process.env.HARNESS_WEB_HOST,
    HARNESS_WEB_PORT: process.env.HARNESS_WEB_PORT,
    HARNESS_WEB_SERVICE_NAME: process.env.HARNESS_WEB_SERVICE_NAME,
    HARNESS_WEB_URL: process.env.HARNESS_WEB_URL,
    HARNESS_WORKSPACE: process.env.HARNESS_WORKSPACE,
    INGRESS_RATE_LIMIT_IDENTITY_SECRET: process.env.INGRESS_RATE_LIMIT_IDENTITY_SECRET,
    NEXT_PUBLIC_API_URL: apiUrl,
    NEXT_PUBLIC_APP_URL: appUrl,
    NEXT_PUBLIC_WEB_URL: webUrl,
    NODE_ENV: process.env.NODE_ENV,
    PORT: process.env.PORT,
  },
  emptyStringAsUndefined: true,
  onValidationError: (issues) => {
    throw new Error(
      [
        "Invalid app environment.",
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
