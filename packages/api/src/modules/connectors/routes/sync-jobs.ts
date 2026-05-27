import { createRoute } from "@hono/zod-openapi"

import { getApiActor, requireApiKey } from "../../../middleware/api-key-auth.js"
import { jsonContentType, jsonResponse } from "../../../openapi.js"

import { runConnectorsRouteEffect } from "../route-errors.js"
import {
  connectorConnectionParamsSchema,
  connectorSyncJobResponseSchema,
  startConnectorSyncRequestSchema,
} from "../schemas.js"

import {
  apiKeySecurity,
  connectorConflictResponse,
  connectorForbiddenResponse,
  connectorNotFoundResponse,
  connectorProviderFailureResponse,
  connectorUnexpectedFailureResponse,
  invalidBodyResponse,
  missingApiKeyResponse,
  startSyncPermissions,
  type ConnectorsRouteApp,
  type ConnectorsRouteRegistrationInput,
} from "./shared.js"

const startSyncRoute = createRoute({
  method: "post",
  operationId: "startConnectorSync",
  path: "/connections/{connectionId}/sync",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: startConnectorSyncRequestSchema,
        },
      },
      required: true,
    },
    params: connectorConnectionParamsSchema,
  },
  responses: {
    201: jsonResponse("The completed connector sync job.", connectorSyncJobResponseSchema),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: connectorForbiddenResponse,
    404: connectorNotFoundResponse,
    409: connectorConflictResponse,
    502: connectorProviderFailureResponse,
    500: connectorUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Start a connector sync.",
  tags: ["Connectors"],
})

export function registerConnectorSyncJobRoutes(
  app: ConnectorsRouteApp,
  input: ConnectorsRouteRegistrationInput
) {
  app.openapi(
    {
      ...startSyncRoute,
      middleware: requireApiKey({
        permissions: startSyncPermissions,
        verifyApiKey: input.verifyApiKey,
      }),
    },
    async (c) => {
      const { connectionId } = c.req.valid("param")

      return c.json(
        await runConnectorsRouteEffect(
          input.service.startSyncEffect(getApiActor(c), {
            connectionId,
            values: c.req.valid("json"),
          })
        ),
        201
      )
    }
  )
}
