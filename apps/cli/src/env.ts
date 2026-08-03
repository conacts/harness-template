import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

export function createCliEnv(runtimeEnv: NodeJS.ProcessEnv = process.env) {
  return createEnv({
    server: {
      HARNESS_API_DIRECT_URL: z.url(),
      HARNESS_API_URL: z.url(),
      HARNESS_WORKSPACE: z.string().min(1),
    },
    runtimeEnvStrict: {
      HARNESS_API_DIRECT_URL: runtimeEnv.HARNESS_API_DIRECT_URL,
      HARNESS_API_URL: runtimeEnv.HARNESS_API_URL,
      HARNESS_WORKSPACE: runtimeEnv.HARNESS_WORKSPACE,
    },
    emptyStringAsUndefined: true,
    onValidationError: (issues) => {
      throw new Error(
        [
          "Invalid CLI environment.",
          "Run `pnpm runtime:setup` before CLI commands.",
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
}

export type CliEnv = ReturnType<typeof createCliEnv>

export function createCliIntegrationTestEnv(runtimeEnv: NodeJS.ProcessEnv = process.env) {
  return createEnv({
    server: {
      BETTER_AUTH_SECRET: z.string().min(32),
      BETTER_AUTH_URL: z.url(),
      DATABASE_URL: z.string().min(1),
      HARNESS_API_DIRECT_URL: z.url(),
      HARNESS_API_URL: z.url(),
      HARNESS_WORKSPACE: z.string().min(1),
    },
    runtimeEnvStrict: {
      BETTER_AUTH_SECRET: runtimeEnv.BETTER_AUTH_SECRET,
      BETTER_AUTH_URL: runtimeEnv.BETTER_AUTH_URL,
      DATABASE_URL: runtimeEnv.DATABASE_URL,
      HARNESS_API_DIRECT_URL: runtimeEnv.HARNESS_API_DIRECT_URL,
      HARNESS_API_URL: runtimeEnv.HARNESS_API_URL,
      HARNESS_WORKSPACE: runtimeEnv.HARNESS_WORKSPACE,
    },
    emptyStringAsUndefined: true,
    onValidationError: (issues) => {
      throw new Error(
        [
          "Missing CLI integration environment.",
          "Run `pnpm runtime:setup` and `pnpm db:setup` before `pnpm --filter cli test:int`.",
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
}

export type CliIntegrationTestEnv = ReturnType<typeof createCliIntegrationTestEnv>

export function createCliMaterializerEnv(runtimeEnv: NodeJS.ProcessEnv = process.env) {
  return createEnv({
    server: {
      DATABASE_URL: z.string().min(1),
      HARNESS_APP_URL: z.string().optional(),
      HARNESS_DATABASE_NAME: z.string().min(1),
      HARNESS_REFERENCE_ORGANIZATION_PASSWORD: z.string().min(8).max(128).optional(),
      HARNESS_WORKSPACE: z.string().min(1),
      NODE_ENV: z.enum(["development", "production", "test"]).optional(),
      VERCEL_ENV: z.enum(["development", "preview", "production"]).optional(),
    },
    runtimeEnvStrict: {
      DATABASE_URL: runtimeEnv.DATABASE_URL,
      HARNESS_APP_URL: runtimeEnv.HARNESS_APP_URL,
      HARNESS_DATABASE_NAME: runtimeEnv.HARNESS_DATABASE_NAME,
      HARNESS_REFERENCE_ORGANIZATION_PASSWORD: runtimeEnv.HARNESS_REFERENCE_ORGANIZATION_PASSWORD,
      HARNESS_WORKSPACE: runtimeEnv.HARNESS_WORKSPACE,
      NODE_ENV: runtimeEnv.NODE_ENV,
      VERCEL_ENV: runtimeEnv.VERCEL_ENV,
    },
    emptyStringAsUndefined: true,
    onValidationError: (issues) => {
      throw new Error(
        [
          "Invalid examples materializer environment.",
          "Run `pnpm runtime:setup` and `pnpm db:setup` before materializing examples.",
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
}

export type CliMaterializerEnv = ReturnType<typeof createCliMaterializerEnv>

export function resolveApiBaseUrl(options: {
  apiUrl?: string
  direct?: boolean
  env: CliEnv
}): string {
  if (options.apiUrl !== undefined && options.apiUrl.length > 0) {
    return validateUrl(options.apiUrl)
  }

  return options.direct === true ? options.env.HARNESS_API_DIRECT_URL : options.env.HARNESS_API_URL
}

function validateUrl(value: string): string {
  try {
    return new URL(value).toString().replace(/\/$/, "")
  } catch {
    throw new Error(`Invalid API URL: ${value}`)
  }
}
