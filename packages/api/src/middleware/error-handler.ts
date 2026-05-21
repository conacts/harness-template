import type { RequestLogger } from "@repo/logger"
import type { Context, NotFoundHandler } from "hono"
import { HTTPException } from "hono/http-exception"

import { ApiError, createApiErrorBody } from "../errors.js"

export function errorHandler(error: Error, c: Context) {
  if (error instanceof ApiError) {
    return c.json(
      createApiErrorBody(error.code, error.message, {
        details: error.details,
      }),
      error.status
    )
  }

  if (error instanceof HTTPException) {
    return c.json(createApiErrorBody("HTTP_ERROR", error.message), error.status)
  }

  captureUnhandledApiError(error, c)

  return c.json(createApiErrorBody("INTERNAL_SERVER_ERROR", "Internal server error"), 500)
}

export const notFoundHandler: NotFoundHandler = (c) =>
  c.json(createApiErrorBody("NOT_FOUND", "Not found"), 404)

function captureUnhandledApiError(error: Error, c: Context) {
  const logger = getLogger(c)

  if (!logger) {
    return
  }

  logger.error("Unhandled API error", {
    api: {
      requestId: getRequestId(c),
    },
    apiErrorCode: "INTERNAL_SERVER_ERROR",
    failure: {
      name: error.name,
    },
  })
}

function getLogger(c: Context): RequestLogger | null {
  const logger = readContextVariable(c, "log")

  return isRequestLogger(logger) ? logger : null
}

function getRequestId(c: Context): string | null {
  const requestId = readContextVariable(c, "requestId")

  return typeof requestId === "string" ? requestId : null
}

function readContextVariable(c: Context, key: string): unknown {
  return Reflect.get(c.var, key)
}

function isRequestLogger(value: unknown): value is RequestLogger {
  return (
    hasCallableProperty(value, "error") &&
    hasCallableProperty(value, "emit") &&
    hasCallableProperty(value, "set")
  )
}

function hasCallableProperty(value: unknown, key: string): boolean {
  if (typeof value !== "object" || value === null) {
    return false
  }

  return typeof Reflect.get(value, key) === "function"
}
