import { createRoute, OpenAPIHono } from "@hono/zod-openapi"

import { jsonResponse } from "../../openapi.js"

import { healthResponseSchema, readinessResponseSchema, type ReadinessCheck } from "./schemas.js"
import { createSystemService, type SystemService } from "./service.js"

export type CreateSystemRoutesOptions = {
  checkDatabase?: () => Promise<ReadinessCheck>
  service?: SystemService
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
  const service =
    options.service ??
    createSystemService({
      checkDatabase: options.checkDatabase,
    })
  const app = new OpenAPIHono()

  app.openapi(healthRoute, (c) => c.json(service.getHealth(), 200))

  app.openapi(readinessRoute, async (c) => {
    const readiness = await service.getReadiness()

    return c.json(readiness, readiness.ok ? 200 : 503)
  })

  return app
}
