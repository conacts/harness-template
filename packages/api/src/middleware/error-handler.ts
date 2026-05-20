import type { Context, NotFoundHandler } from "hono"
import { HTTPException } from "hono/http-exception"
import type { RequestIdVariables } from "hono/request-id"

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

  console.error("Unhandled API error:", { requestId: getRequestId(c) }, error)

  return c.json(createApiErrorBody("INTERNAL_SERVER_ERROR", "Internal server error"), 500)
}

export const notFoundHandler: NotFoundHandler = (c) =>
  c.json(createApiErrorBody("NOT_FOUND", "Not found"), 404)

function getRequestId(c: Context): string | null {
  return (c.var as Partial<RequestIdVariables>).requestId ?? null
}
