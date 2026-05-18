import type { Context, NotFoundHandler } from "hono"
import { HTTPException } from "hono/http-exception"

import { ApiError } from "../errors.js"

type JsonError = {
  details?: unknown
  error: string
}

export function errorHandler(error: Error, c: Context) {
  if (error instanceof ApiError) {
    const body: JsonError = {
      error: error.message,
    }

    if (error.details) {
      body.details = error.details
    }

    return c.json(body, error.status)
  }

  if (error instanceof HTTPException) {
    return c.json({ error: error.message }, error.status)
  }

  console.error("Unhandled API error:", error)

  return c.json({ error: "Internal server error" }, 500)
}

export const notFoundHandler: NotFoundHandler = (c) =>
  c.json({ error: "Not found" }, 404)
