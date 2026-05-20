import { Hono } from "hono"
import { HTTPException } from "hono/http-exception"
import type { RequestIdVariables } from "hono/request-id"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ApiError } from "../errors.js"

import { errorHandler, notFoundHandler } from "./error-handler.js"

describe("errorHandler", () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("serializes ApiError instances with stable codes and details", async () => {
    const app = createErrorTestApp()

    app.get("/api-error", () => {
      throw new ApiError(400, "VALIDATION_FAILED", "Validation failed.", {
        details: [
          {
            message: "Expected a value.",
            path: ["name"],
          },
        ],
      })
    })

    const response = await app.request("/api-error")

    await expect(response.json()).resolves.toEqual({
      code: "VALIDATION_FAILED",
      details: [
        {
          message: "Expected a value.",
          path: ["name"],
        },
      ],
      error: "Validation failed.",
    })
    expect(response.status).toBe(400)
  })

  it("serializes framework HTTP exceptions as HTTP errors", async () => {
    const app = createErrorTestApp()

    app.get("/http-error", () => {
      throw new HTTPException(418, {
        message: "Short and stout.",
      })
    })

    const response = await app.request("/http-error")

    await expect(response.json()).resolves.toEqual({
      code: "HTTP_ERROR",
      error: "Short and stout.",
    })
    expect(response.status).toBe(418)
  })

  it("serializes unexpected errors as internal server errors", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined)
    const app = createErrorTestApp({
      requestId: "req_test",
    })

    app.get("/unexpected-error", () => {
      throw new Error("Database password should not leak.")
    })

    const response = await app.request("/unexpected-error")

    await expect(response.json()).resolves.toEqual({
      code: "INTERNAL_SERVER_ERROR",
      error: "Internal server error",
    })
    expect(response.status).toBe(500)
    expect(consoleError).toHaveBeenCalledWith(
      "Unhandled API error:",
      {
        requestId: "req_test",
      },
      expect.any(Error)
    )
  })

  it("serializes missing routes as not found errors", async () => {
    const app = createErrorTestApp()
    const response = await app.request("/missing")

    await expect(response.json()).resolves.toEqual({
      code: "NOT_FOUND",
      error: "Not found",
    })
    expect(response.status).toBe(404)
  })
})

function createErrorTestApp(options: { requestId?: string } = {}) {
  const app = new Hono<{ Variables: RequestIdVariables }>()

  if (options.requestId) {
    app.use("*", async (c, next) => {
      c.set("requestId", options.requestId!)
      await next()
    })
  }

  app.onError(errorHandler)
  app.notFound(notFoundHandler)

  return app
}
