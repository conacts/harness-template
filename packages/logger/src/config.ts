import type { LoggerConfig } from "evlog"
import { initLogger } from "evlog"

import { createLoggerDrain, type CreateLoggerDrainOptions, type LoggerDrain } from "./drains.js"
import { env as defaultEnv, type LoggerEnv } from "./env.js"

export type CreateLoggerConfigOptions = {
  readonly env?: LoggerEnv
  readonly drain?: LoggerDrain
  readonly drainOptions?: Omit<CreateLoggerDrainOptions, "env">
  readonly environment?: string
  readonly serviceName?: string
}

export function createLoggerConfig(options: CreateLoggerConfigOptions = {}): LoggerConfig {
  const loggerEnv = options.env ?? defaultEnv
  const drain = options.drain ?? createLoggerDrain({ env: loggerEnv, ...options.drainOptions })

  return {
    drain,
    env: {
      environment: options.environment ?? loggerEnv.LOGGER_ENVIRONMENT,
      service: options.serviceName ?? loggerEnv.LOGGER_SERVICE_NAME,
    },
    minLevel: loggerEnv.LOGGER_LEVEL,
    redact: true,
    silent: loggerEnv.LOGGER_DRAIN === "none",
    _suppressDrainWarning: loggerEnv.LOGGER_DRAIN === "none",
  }
}

export function initializeLogger(options: CreateLoggerConfigOptions = {}): LoggerConfig {
  const config = createLoggerConfig(options)

  initLogger(config)

  return config
}

export type { LoggerConfig }
