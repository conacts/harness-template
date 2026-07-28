import type { RequestLogger } from "@repo/logger"
import { Hono } from "hono"
import { HTTPException } from "hono/http-exception"
import type { RequestIdVariables } from "hono/request-id"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ApiError } from "../errors.js"

import { errorHandler, notFoundHandler } from "./error-handler.js"
import type { ApiLoggerVariables } from "./request-logging.js"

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
    const loggerError = vi.fn<RequestLogger["error"]>()
    const app = createErrorTestApp({
      logger: createTestRequestLogger({
        error: loggerError,
      }),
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
    expect(loggerError).toHaveBeenCalledWith("Unhandled API error", {
      api: {
        requestId: "req_test",
      },
      apiErrorCode: "INTERNAL_SERVER_ERROR",
      failure: {
        name: "Error",
      },
    })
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

function createErrorTestApp(options: { logger?: RequestLogger; requestId?: string } = {}) {
  const app = new Hono<{ Variables: Partial<ApiLoggerVariables> & Partial<RequestIdVariables> }>()

  if (
    options.logger !== undefined ||
    (options.requestId !== undefined && options.requestId.length > 0)
  ) {
    app.use("*", async (c, next) => {
      if (options.logger) {
        c.set("log", options.logger)
      }

      if (options.requestId !== undefined && options.requestId.length > 0) {
        c.set("requestId", options.requestId)
      }

      await next()
    })
  }

  app.onError(errorHandler)
  app.notFound(notFoundHandler)

  return app
}

function createTestRequestLogger(overrides: Partial<RequestLogger> = {}): RequestLogger {
  return {
    emit: vi.fn<RequestLogger["emit"]>(() => null),
    error: vi.fn<RequestLogger["error"]>(),
    getContext: vi.fn<RequestLogger["getContext"]>(() => ({})),
    info: vi.fn<RequestLogger["info"]>(),
    set: vi.fn<RequestLogger["set"]>(),
    setLevel: vi.fn<RequestLogger["setLevel"]>(),
    warn: vi.fn<RequestLogger["warn"]>(),
    ...overrides,
  }
}
