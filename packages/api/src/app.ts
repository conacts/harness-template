import { createRoute, OpenAPIHono, z } from "@hono/zod-openapi"
import { requestId } from "hono/request-id"
import { secureHeaders } from "hono/secure-headers"

import { errorHandler, notFoundHandler } from "./middleware/error-handler.js"
import type { ApiKeyVerifier } from "./middleware/api-key-auth.js"
import { validationErrorHook } from "./middleware/validation.js"
import { createIdentityRoutes } from "./modules/identity/index.js"
import {
  createProjectRoutes,
  type ProjectsService,
} from "./modules/projects/index.js"

const healthResponseSchema = z
  .object({
    ok: z.literal(true).openapi({
      example: true,
    }),
    service: z.literal("api").openapi({
      example: "api",
    }),
  })
  .openapi("HealthResponse")

const readinessDependencySchema = z
  .object({
    error: z.string().optional().openapi({
      example: "database unavailable",
    }),
    ok: z.boolean().openapi({
      example: true,
    }),
  })
  .openapi("ReadinessDependency")

const readinessResponseSchema = z
  .object({
    database: readinessDependencySchema,
    ok: z.boolean().openapi({
      example: true,
    }),
  })
  .openapi("ReadinessResponse")

const healthRoute = createRoute({
  method: "get",
  operationId: "getHealth",
  path: "/health",
  summary: "Check whether the API process is running.",
  tags: ["System"],
  responses: {
    200: {
      content: {
        "application/json": {
          schema: healthResponseSchema,
        },
      },
      description: "The API process is healthy.",
    },
  },
})

const readinessRoute = createRoute({
  method: "get",
  operationId: "getReady",
  path: "/ready",
  summary: "Check whether the API can reach required dependencies.",
  tags: ["System"],
  responses: {
    200: {
      content: {
        "application/json": {
          schema: readinessResponseSchema,
        },
      },
      description: "The API is ready to serve requests.",
    },
    503: {
      content: {
        "application/json": {
          schema: readinessResponseSchema,
        },
      },
      description:
        "The API process is running but a dependency is unavailable.",
    },
  },
})

export type ReadinessCheck = {
  ok: boolean
  error?: string
}

export type AuthRequestHandler = (
  request: Request
) => Promise<Response> | Response

export type CreateApiAppOptions = {
  authRequestHandler?: AuthRequestHandler
  checkDatabase?: () => Promise<ReadinessCheck>
  projectsService?: ProjectsService
  verifyApiKey?: ApiKeyVerifier
}

async function defaultCheckDatabase(): Promise<ReadinessCheck> {
  const { pool } = await import("@repo/db/client")

  await pool.query("select 1")

  return { ok: true }
}

async function defaultAuthRequestHandler(request: Request): Promise<Response> {
  const { auth } = await import("@repo/auth/server")

  return auth.handler(request)
}

async function defaultVerifyApiKey(
  options: Parameters<ApiKeyVerifier>[0]
): ReturnType<ApiKeyVerifier> {
  const { verifyApiKey } = await import("@repo/auth/server")

  return verifyApiKey(options)
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }

  return "Unknown readiness error."
}

export function createApiApp(options: CreateApiAppOptions = {}) {
  const authRequestHandler =
    options.authRequestHandler ?? defaultAuthRequestHandler
  const checkDatabase = options.checkDatabase ?? defaultCheckDatabase
  const verifyApiKey = options.verifyApiKey ?? defaultVerifyApiKey
  const app = new OpenAPIHono({
    defaultHook: validationErrorHook,
  })

  app.use("*", requestId())
  app.use("*", secureHeaders())
  app.onError(errorHandler)
  app.notFound(notFoundHandler)

  app.openapi(healthRoute, (c) =>
    c.json(
      {
        ok: true,
        service: "api",
      },
      200
    )
  )

  app.openapi(readinessRoute, async (c) => {
    try {
      const database = await checkDatabase()

      if (!database.ok) {
        return c.json(
          {
            database,
            ok: false,
          },
          503
        )
      }

      return c.json(
        {
          database,
          ok: true,
        },
        200
      )
    } catch (error) {
      return c.json(
        {
          database: {
            error: getErrorMessage(error),
            ok: false,
          },
          ok: false,
        },
        503
      )
    }
  })

  app.route(
    "/identity",
    createIdentityRoutes({
      authBasePath: "/api/auth",
      verifyApiKey,
    })
  )
  app.route(
    "/projects",
    createProjectRoutes({
      service: options.projectsService,
      verifyApiKey,
    })
  )
  app.on(["GET", "POST"], "/api/auth/*", (c) => authRequestHandler(c.req.raw))
  app.openAPIRegistry.registerComponent("securitySchemes", "ApiKeyAuth", {
    in: "header",
    name: "x-api-key",
    type: "apiKey",
  })
  app.doc("/openapi.json", {
    info: {
      description: "Internal API for harness-built applications.",
      title: "Harness Template API",
      version: "0.0.0",
    },
    openapi: "3.0.0",
    servers: [
      {
        description: "Current API origin.",
        url: "/",
      },
    ],
  })

  return app
}

export const app = createApiApp()

export type ApiApp = ReturnType<typeof createApiApp>
export type AppType = typeof app
