import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

import { PreviewDatabaseLifecycleError } from "./types.js"

const positiveNumber = z.coerce.number().positive()
const nonNegativeNumber = z.coerce.number().nonnegative()

export type PreviewDatabaseRuntimeEnv = Partial<Record<keyof typeof schemas, string>>

const schemas = {
  GITHUB_REPOSITORY: z.string().regex(/^[^/\s]+\/[^/\s]+$/u),
  GITHUB_TOKEN: z.string().min(1),
  NEON_API_KEY: z.string().min(1),
  NEON_DATABASE_NAME: z.string().min(1),
  NEON_PARENT_BRANCH_ID: z.string().min(1),
  NEON_PROJECT_ID: z.string().min(1),
  NEON_ROLE_NAME: z.string().min(1),
  PREVIEW_DATABASE_ESTIMATED_HOURLY_COST_USD: nonNegativeNumber,
  PREVIEW_DATABASE_MAX_ACTIVE: z.coerce.number().int().positive(),
  PREVIEW_DATABASE_MAX_HOURLY_COST_USD: nonNegativeNumber,
  PREVIEW_DATABASE_TTL_HOURS: positiveNumber,
  VERCEL_API_PROJECT_ID: z.string().min(1),
  VERCEL_TEAM_ID: z.string().min(1),
  VERCEL_TOKEN: z.string().min(1),
} as const

export const createPreviewDatabaseEnv = (runtimeEnv: PreviewDatabaseRuntimeEnv = process.env) =>
  createEnv({
    server: schemas,
    runtimeEnvStrict: {
      GITHUB_REPOSITORY: runtimeEnv.GITHUB_REPOSITORY,
      GITHUB_TOKEN: runtimeEnv.GITHUB_TOKEN,
      NEON_API_KEY: runtimeEnv.NEON_API_KEY,
      NEON_DATABASE_NAME: runtimeEnv.NEON_DATABASE_NAME,
      NEON_PARENT_BRANCH_ID: runtimeEnv.NEON_PARENT_BRANCH_ID,
      NEON_PROJECT_ID: runtimeEnv.NEON_PROJECT_ID,
      NEON_ROLE_NAME: runtimeEnv.NEON_ROLE_NAME,
      PREVIEW_DATABASE_ESTIMATED_HOURLY_COST_USD:
        runtimeEnv.PREVIEW_DATABASE_ESTIMATED_HOURLY_COST_USD,
      PREVIEW_DATABASE_MAX_ACTIVE: runtimeEnv.PREVIEW_DATABASE_MAX_ACTIVE,
      PREVIEW_DATABASE_MAX_HOURLY_COST_USD: runtimeEnv.PREVIEW_DATABASE_MAX_HOURLY_COST_USD,
      PREVIEW_DATABASE_TTL_HOURS: runtimeEnv.PREVIEW_DATABASE_TTL_HOURS,
      VERCEL_API_PROJECT_ID: runtimeEnv.VERCEL_API_PROJECT_ID,
      VERCEL_TEAM_ID: runtimeEnv.VERCEL_TEAM_ID,
      VERCEL_TOKEN: runtimeEnv.VERCEL_TOKEN,
    },
    emptyStringAsUndefined: true,
    onValidationError: (issues) => {
      const names = issues
        .map((issue) => issue.path?.map((segment) => String(segment)).join("."))
        .filter((name): name is string => Boolean(name))
      throw new PreviewDatabaseLifecycleError(
        "invalid_environment",
        `Invalid preview database environment: ${names.join(", ")}.`
      )
    },
  })
