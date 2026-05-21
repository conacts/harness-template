import type { RequestLogger } from "@repo/logger"
import {
  createHonoLoggerMiddleware,
  type CreateHonoLoggerMiddlewareOptions,
} from "@repo/logger/hono"

export const apiLoggerServiceName = "api"

export type ApiLoggerVariables = {
  log: RequestLogger
}

export type ApiRequestLoggingOptions = Omit<
  CreateHonoLoggerMiddlewareOptions,
  "environment" | "serviceName"
> & {
  readonly environment?: string
  readonly serviceName?: string
}

export function createApiRequestLoggingMiddleware(options: ApiRequestLoggingOptions = {}) {
  const { enrich, environment, serviceName = apiLoggerServiceName, ...loggerOptions } = options

  return createHonoLoggerMiddleware({
    ...loggerOptions,
    environment,
    serviceName,
    enrich: async (context) => {
      if (context.request) {
        context.event.api = {
          path: context.request.path,
          requestId: context.request.requestId,
        }
      }

      await enrich?.(context)
    },
  })
}
