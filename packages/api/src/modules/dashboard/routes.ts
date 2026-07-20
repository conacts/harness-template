import { createRoute, OpenAPIHono } from "@hono/zod-openapi"
import type { SessionActorResolver } from "@repo/auth"

import type { ApiKeyVerifier } from "../../middleware/api-key-auth.js"
import {
  getProductActor,
  requireProductActor,
  type ProductAuthVariables,
} from "../../middleware/product-auth.js"
import { validationErrorHook } from "../../middleware/validation.js"
import { jsonResponse } from "../../openapi.js"
import { errorResponseSchema } from "../../schemas.js"

import { runDashboardRouteEffect } from "./route-errors.js"
import { dashboardResponseSchema } from "./schemas.js"
import { createDashboardService, type DashboardService } from "./service.js"

type CreateDashboardRoutesOptions = {
  readonly resolveSessionActor: SessionActorResolver
  readonly service?: DashboardService
  readonly verifyApiKey: ApiKeyVerifier
}

const productActorSecurity: Array<Record<string, string[]>> = [
  { ApiKeyAuth: [] },
  { BrowserSessionAuth: [] },
]

const getDashboardRoute = createRoute({
  method: "get",
  operationId: "getDashboard",
  path: "/",
  responses: {
    200: jsonResponse("Organization-scoped dashboard read model.", dashboardResponseSchema),
    401: jsonResponse("A valid API key or browser session is required.", errorResponseSchema),
    403: jsonResponse("The actor cannot read this organization dashboard.", errorResponseSchema),
    500: jsonResponse("Dashboard data could not be read.", errorResponseSchema),
  },
  security: productActorSecurity,
  summary: "Get the current organization's dashboard.",
  tags: ["Dashboard"],
})

export function createDashboardRoutes(options: CreateDashboardRoutesOptions) {
  const app = new OpenAPIHono<{ Variables: ProductAuthVariables }>({
    defaultHook: validationErrorHook,
  })
  const service = options.service ?? createDashboardService()

  app.openapi(
    {
      ...getDashboardRoute,
      middleware: requireProductActor({
        permissions: {
          organization: ["read"],
          workspace: ["read"],
        },
        resolveSessionActor: options.resolveSessionActor,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) =>
      c.json(await runDashboardRouteEffect(service.getDashboardEffect(getProductActor(c))), 200)
  )

  return app
}
