import { createRoute, OpenAPIHono } from "@hono/zod-openapi"

import {
  type ApiAuthVariables,
  type ApiKeyVerifier,
  getApiActor,
  requireApiKey,
} from "../../middleware/api-key-auth.js"
import { validationErrorHook } from "../../middleware/validation.js"
import { jsonResponse } from "../../openapi.js"
import { errorResponseSchema } from "../../schemas.js"

import { apiActorContextResponseSchema, identityOverviewResponseSchema } from "./schemas.js"
import { createIdentityService, type IdentityService } from "./service.js"

type CreateIdentityRoutesOptions = {
  authBasePath: string
  service?: IdentityService
  verifyApiKey: ApiKeyVerifier
}

const identityOverviewRoute = createRoute({
  method: "get",
  operationId: "getIdentity",
  path: "/",
  summary: "Describe the identity domain module.",
  tags: ["Identity"],
  responses: {
    200: jsonResponse("Identity module metadata.", identityOverviewResponseSchema),
  },
})

const apiKeyContextRoute = createRoute({
  method: "get",
  operationId: "getApiKeyContext",
  path: "/api-key/context",
  summary: "Return the normalized actor context for the current API key.",
  tags: ["Identity"],
  security: [
    {
      ApiKeyAuth: [],
    },
  ],
  responses: {
    200: jsonResponse("The verified API key actor context.", apiActorContextResponseSchema),
    401: jsonResponse("The request is missing a valid API key.", errorResponseSchema),
  },
})

export function createIdentityRoutes(options: CreateIdentityRoutesOptions) {
  const service =
    options.service ??
    createIdentityService({
      authBasePath: options.authBasePath,
    })
  const app = new OpenAPIHono<{ Variables: ApiAuthVariables }>({
    defaultHook: validationErrorHook,
  })

  app.openapi(identityOverviewRoute, (c) => c.json(service.getOverview(), 200))

  app.openapi(
    {
      ...apiKeyContextRoute,
      middleware: requireApiKey({
        verifyApiKey: options.verifyApiKey,
      }),
    },
    (c) => c.json(getApiActor(c), 200)
  )

  return app
}
