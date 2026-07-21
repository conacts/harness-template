import { createRoute } from "@hono/zod-openapi"

import { getApiActor, requireApiKey } from "../../../middleware/api-key-auth.js"
import { jsonContentType, jsonResponse } from "../../../openapi.js"

import { runConnectorsRouteEffect } from "../route-errors.js"
import {
  connectorExternalResourceParamsSchema,
  fetchConnectorArtifactRequestSchema,
  fetchConnectorArtifactResponseSchema,
  materializeConnectorArtifactRequestSchema,
  materializeConnectorArtifactResponseSchema,
} from "../schemas.js"

import {
  apiKeySecurity,
  connectorConflictResponse,
  connectorForbiddenResponse,
  connectorMaterializationFailureResponse,
  connectorNotFoundResponse,
  connectorProviderFailureResponse,
  connectorUnexpectedFailureResponse,
  fetchArtifactPermissions,
  invalidBodyResponse,
  materializeConnectorPermissions,
  missingApiKeyResponse,
  type ConnectorsRouteApp,
  type ConnectorsRouteRegistrationInput,
} from "./shared.js"

const fetchArtifactRoute = createRoute({
  method: "post",
  operationId: "fetchConnectorArtifact",
  path: "/resources/{externalResourceId}/artifact",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: fetchConnectorArtifactRequestSchema,
        },
      },
      required: true,
    },
    params: connectorExternalResourceParamsSchema,
  },
  responses: {
    201: jsonResponse("The fetched connector artifact.", fetchConnectorArtifactResponseSchema),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: connectorForbiddenResponse,
    404: connectorNotFoundResponse,
    409: connectorConflictResponse,
    502: connectorProviderFailureResponse,
    500: connectorUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Fetch a connector external artifact.",
  tags: ["Connectors"],
})

const materializeArtifactRoute = createRoute({
  method: "post",
  operationId: "materializeConnectorArtifact",
  path: "/resources/{externalResourceId}/materialize",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: materializeConnectorArtifactRequestSchema,
        },
      },
      required: true,
    },
    params: connectorExternalResourceParamsSchema,
  },
  responses: {
    201: jsonResponse(
      "The materialized connector artifact.",
      materializeConnectorArtifactResponseSchema
    ),
    400: connectorMaterializationFailureResponse,
    401: missingApiKeyResponse,
    403: connectorMaterializationFailureResponse,
    404: connectorMaterializationFailureResponse,
    409: connectorConflictResponse,
    502: connectorProviderFailureResponse,
    500: connectorMaterializationFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Fetch a connector artifact and materialize it as a connector-backed document version.",
  tags: ["Connectors"],
})

export function registerConnectorExternalArtifactRoutes(
  app: ConnectorsRouteApp,
  input: ConnectorsRouteRegistrationInput
) {
  app.openapi(
    {
      ...fetchArtifactRoute,
      middleware: requireApiKey({
        permissions: fetchArtifactPermissions,
        verifyApiKey: input.verifyApiKey,
      }),
    },
    async (c) => {
      const { externalResourceId } = c.req.valid("param")

      return c.json(
        await runConnectorsRouteEffect(
          input.service.fetchArtifactEffect(getApiActor(c), {
            externalResourceId,
            values: c.req.valid("json"),
          })
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...materializeArtifactRoute,
      middleware: requireApiKey({
        permissions: materializeConnectorPermissions,
        verifyApiKey: input.verifyApiKey,
      }),
    },
    async (c) => {
      const { externalResourceId } = c.req.valid("param")

      return c.json(
        await runConnectorsRouteEffect(
          input.service.materializeArtifactEffect(getApiActor(c), {
            externalResourceId,
            values: c.req.valid("json"),
          })
        ),
        201
      )
    }
  )
}
