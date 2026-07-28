import process from "node:process"

import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

export const loggerDrainModes = ["console", "fs", "posthog", "none"] as const

export type LoggerDrainMode = (typeof loggerDrainModes)[number]

export type LoggerRuntimeEnv = {
  readonly LOGGER_ENVIRONMENT?: string
  readonly LOGGER_DRAIN?: string
  readonly LOGGER_FS_DIRECTORY?: string
  readonly LOGGER_LEVEL?: string
  readonly LOGGER_SERVICE_NAME?: string
  readonly NODE_ENV?: string
  readonly POSTHOG_LOGS_API_KEY?: string
  readonly POSTHOG_LOGS_HOST?: string
  readonly VERCEL_ENV?: string
}

export const loggerDrainModeSchema = z.enum(loggerDrainModes).default("console")
export const loggerEnvironmentSchema = z.string().min(1).default("development")
export const loggerLevelSchema = z.enum(["debug", "info", "warn", "error"]).default("info")
export const loggerServiceNameSchema = z.string().min(1).default("harness-template")
export const postHogLogsApiKeySchema = z
  .string()
  .startsWith("phc_", {
    message: "Expected a PostHog project API key starting with phc_.",
  })
  .optional()
export const postHogLogsHostSchema = z.url().default("https://us.i.posthog.com")
export const loggerFileDirectorySchema = z
  .string()
  .min(1)
  .refine((value) => !value.includes("\0"), {
    message: "Expected a filesystem path without null bytes.",
  })
  .default(".evlog/logs")

export const createLoggerEnv = (runtimeEnv: LoggerRuntimeEnv = process.env) => {
  const parsed = createEnv({
    server: {
      LOGGER_DRAIN: loggerDrainModeSchema,
      LOGGER_ENVIRONMENT: loggerEnvironmentSchema,
      LOGGER_FS_DIRECTORY: loggerFileDirectorySchema,
      LOGGER_LEVEL: loggerLevelSchema,
      LOGGER_SERVICE_NAME: loggerServiceNameSchema,
      POSTHOG_LOGS_API_KEY: postHogLogsApiKeySchema,
      POSTHOG_LOGS_HOST: postHogLogsHostSchema,
    },
    runtimeEnvStrict: {
      LOGGER_DRAIN: runtimeEnv.LOGGER_DRAIN,
      LOGGER_ENVIRONMENT:
        runtimeEnv.LOGGER_ENVIRONMENT ?? runtimeEnv.VERCEL_ENV ?? runtimeEnv.NODE_ENV,
      LOGGER_FS_DIRECTORY: runtimeEnv.LOGGER_FS_DIRECTORY,
      LOGGER_LEVEL: runtimeEnv.LOGGER_LEVEL,
      LOGGER_SERVICE_NAME: runtimeEnv.LOGGER_SERVICE_NAME,
      POSTHOG_LOGS_API_KEY: runtimeEnv.POSTHOG_LOGS_API_KEY,
      POSTHOG_LOGS_HOST: runtimeEnv.POSTHOG_LOGS_HOST,
    },
    emptyStringAsUndefined: true,
    onValidationError: (issues) => {
      throw new Error(
        [
          "Invalid logger environment.",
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

  if (
    parsed.LOGGER_DRAIN === "posthog" &&
    (parsed.POSTHOG_LOGS_API_KEY === undefined || parsed.POSTHOG_LOGS_API_KEY.length === 0)
  ) {
    throw new Error(
      [
        "Invalid logger environment.",
        "- POSTHOG_LOGS_API_KEY: Required when LOGGER_DRAIN=posthog.",
      ].join("\n")
    )
  }

  return parsed
}

export type LoggerEnv = ReturnType<typeof createLoggerEnv>

export const env = createLoggerEnv()
