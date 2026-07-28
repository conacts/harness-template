import type { DrainContext, LoggerConfig } from "evlog"
import { createFsDrain, readFsLogs, tailFsLogs } from "evlog/fs"
import { createDrainPipeline, type DrainPipelineOptions } from "evlog/pipeline"
import { createPostHogDrain } from "evlog/posthog"

import { env as defaultEnv, type LoggerEnv } from "./env.js"

export const DEFAULT_LOG_DIRECTORY = ".evlog/logs"
export const DEFAULT_LOG_MAX_FILES = 14

export const DEFAULT_DRAIN_PIPELINE_OPTIONS = {
  batch: {
    size: 50,
    intervalMs: 5_000,
  },
  retry: {
    maxAttempts: 3,
    backoff: "exponential",
    initialDelayMs: 1_000,
    maxDelayMs: 30_000,
  },
  maxBufferSize: 1_000,
} as const satisfies DrainPipelineOptions<DrainContext>

export type LoggerDrain = NonNullable<LoggerConfig["drain"]>
export type FlushableLoggerDrain = LoggerDrain & {
  readonly pending?: number
  readonly flush?: () => Promise<void>
}

export type CreateLocalFileDrainOptions = {
  readonly directory?: string
  readonly pipeline?: false | DrainPipelineOptions<DrainContext>
}

export type CreatePostHogLogsDrainOptions = {
  readonly env?: LoggerEnv
  readonly pipeline?: false | DrainPipelineOptions<DrainContext>
}

export type CreateLoggerDrainOptions = {
  readonly env?: LoggerEnv
  readonly pipeline?: false | DrainPipelineOptions<DrainContext>
}

export function createLocalFileDrain(
  options: CreateLocalFileDrainOptions = {}
): FlushableLoggerDrain {
  const drain = createFsDrain({
    dir: options.directory ?? DEFAULT_LOG_DIRECTORY,
    maxFiles: DEFAULT_LOG_MAX_FILES,
    pretty: false,
  })

  if (options.pipeline === false) {
    return drain
  }

  return createDrainPipeline<DrainContext>(options.pipeline ?? DEFAULT_DRAIN_PIPELINE_OPTIONS)(
    drain
  )
}

export function createPostHogLogsDrain(
  options: CreatePostHogLogsDrainOptions = {}
): FlushableLoggerDrain {
  const loggerEnv = options.env ?? defaultEnv

  if (loggerEnv.POSTHOG_LOGS_API_KEY === undefined || loggerEnv.POSTHOG_LOGS_API_KEY.length === 0) {
    throw new Error(
      [
        "Invalid logger environment.",
        "- POSTHOG_LOGS_API_KEY: Required to create the PostHog Logs drain.",
      ].join("\n")
    )
  }

  const drain = createPostHogDrain({
    apiKey: loggerEnv.POSTHOG_LOGS_API_KEY,
    host: loggerEnv.POSTHOG_LOGS_HOST,
    mode: "logs",
  })

  if (options.pipeline === false) {
    return drain
  }

  return createDrainPipeline<DrainContext>(options.pipeline ?? DEFAULT_DRAIN_PIPELINE_OPTIONS)(
    drain
  )
}

export function createLoggerDrain(
  options: CreateLoggerDrainOptions = {}
): FlushableLoggerDrain | undefined {
  const loggerEnv = options.env ?? defaultEnv

  switch (loggerEnv.LOGGER_DRAIN) {
    case "fs":
      return createLocalFileDrain({
        directory: loggerEnv.LOGGER_FS_DIRECTORY,
        pipeline: options.pipeline,
      })
    case "posthog":
      return createPostHogLogsDrain({
        env: loggerEnv,
        pipeline: options.pipeline,
      })
    case "console":
    case "none":
      return undefined
  }
}

export { readFsLogs, tailFsLogs }
export type { DrainContext, DrainPipelineOptions }
