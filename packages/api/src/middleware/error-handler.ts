import type { Context, NotFoundHandler } from "hono"
import { HTTPException } from "hono/http-exception"

import { ApiError, type ApiErrorCode } from "../errors.js"

type JsonError = {
  code: ApiErrorCode
  details?: unknown
  error: string
}

export function errorHandler(error: Error, c: Context) {
  if (error instanceof ApiError) {
    const body: JsonError = {
      code: error.code,
      error: error.message,
    }

    if (error.details !== undefined) {
      body.details = error.details
    }

    return c.json(body, error.status)
  }

  if (error instanceof HTTPException) {
    return c.json(
      {
        code: "HTTP_ERROR",
        error: error.message,
      } satisfies JsonError,
      error.status
    )
  }

  console.error("Unhandled API error:", error)

  return c.json(
    {
      code: "INTERNAL_SERVER_ERROR",
      error: "Internal server error",
    } satisfies JsonError,
    500
  )
}

export const notFoundHandler: NotFoundHandler = (c) =>
  c.json(
    {
      code: "NOT_FOUND",
      error: "Not found",
    } satisfies JsonError,
    404
  )
