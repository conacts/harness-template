import { createRoute } from "@hono/zod-openapi"

import { getApiActor, requireApiKey } from "../../../middleware/api-key-auth.js"
import { jsonResponse } from "../../../openapi.js"

import { runConnectorsRouteEffect } from "../route-errors.js"
import {
  connectorExternalResourceListQuerySchema,
  connectorExternalResourceListResponseSchema,
} from "../schemas.js"

import {
  apiKeySecurity,
  connectorForbiddenResponse,
  connectorUnexpectedFailureResponse,
  invalidBodyResponse,
  missingApiKeyResponse,
  readExternalResourcePermissions,
  type ConnectorsRouteApp,
  type ConnectorsRouteRegistrationInput,
} from "./shared.js"

const listExternalResourcesRoute = createRoute({
  method: "get",
  operationId: "listConnectorExternalResources",
  path: "/resources",
  request: {
    query: connectorExternalResourceListQuerySchema,
  },
  responses: {
    200: jsonResponse(
      "Connector external resources for the organization.",
      connectorExternalResourceListResponseSchema
    ),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: connectorForbiddenResponse,
    500: connectorUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "List connector external resources.",
  tags: ["Connectors"],
})

export function registerConnectorExternalResourceRoutes(
  app: ConnectorsRouteApp,
  input: ConnectorsRouteRegistrationInput
) {
  app.openapi(
    {
      ...listExternalResourcesRoute,
      middleware: requireApiKey({
        permissions: readExternalResourcePermissions,
        verifyApiKey: input.verifyApiKey,
      }),
    },
    async (c) => {
      return c.json(
        await runConnectorsRouteEffect(
          input.service.listExternalResourcesEffect(getApiActor(c), c.req.valid("query"))
        ),
        200
      )
    }
  )
}
