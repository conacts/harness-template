import { createRoute, OpenAPIHono } from "@hono/zod-openapi"

import { jsonResponse } from "../../openapi.js"

import { healthResponseSchema, readinessResponseSchema, type ReadinessCheck } from "./schemas.js"

export type CreateSystemRoutesOptions = {
  checkDatabase?: () => Promise<ReadinessCheck>
}

const healthRoute = createRoute({
  method: "get",
  operationId: "getHealth",
  path: "/health",
  summary: "Check whether the API process is running.",
  tags: ["System"],
  responses: {
    200: jsonResponse("The API process is healthy.", healthResponseSchema),
  },
})

const readinessRoute = createRoute({
  method: "get",
  operationId: "getReady",
  path: "/ready",
  summary: "Check whether the API can reach required dependencies.",
  tags: ["System"],
  responses: {
    200: jsonResponse("The API is ready to serve requests.", readinessResponseSchema),
    503: jsonResponse(
      "The API process is running but a dependency is unavailable.",
      readinessResponseSchema
    ),
  },
})

export function createSystemRoutes(options: CreateSystemRoutesOptions = {}) {
  const checkDatabase = options.checkDatabase ?? defaultCheckDatabase
  const app = new OpenAPIHono()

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

  return app
}

async function defaultCheckDatabase(): Promise<ReadinessCheck> {
  const { pool } = await import("@repo/db/client")

  await pool.query("select 1")

  return { ok: true }
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message
  }

  return "Unknown readiness error."
}
