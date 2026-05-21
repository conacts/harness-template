import { evlog, type EvlogHonoOptions, type EvlogVariables } from "evlog/hono"

import { initializeLogger } from "./config.js"
import { createLoggerDrain, type CreateLoggerDrainOptions } from "./drains.js"
import { env as defaultEnv, type LoggerEnv } from "./env.js"

export type CreateHonoLoggerMiddlewareOptions = Omit<EvlogHonoOptions, "drain"> & {
  readonly drain?: EvlogHonoOptions["drain"]
  readonly drainOptions?: Omit<CreateLoggerDrainOptions, "env">
  readonly env?: LoggerEnv
  readonly environment?: string
  readonly initialize?: boolean
  readonly serviceName?: string
}

export function createHonoLoggerMiddleware(options: CreateHonoLoggerMiddlewareOptions = {}) {
  const {
    drain,
    drainOptions,
    env = defaultEnv,
    environment,
    initialize = true,
    redact = true,
    serviceName,
    ...evlogOptions
  } = options
  const resolvedDrain = drain ?? createLoggerDrain({ env, ...drainOptions })

  if (initialize) {
    initializeLogger({
      drain: resolvedDrain,
      drainOptions,
      env,
      environment,
      serviceName,
    })
  }

  return evlog({
    ...evlogOptions,
    drain: resolvedDrain,
    redact,
  })
}

export type { EvlogHonoOptions, EvlogVariables }
