import { createRoute } from "@hono/zod-openapi"

import { getApiActor, requireApiKey } from "../../../middleware/api-key-auth.js"
import { jsonContentType, jsonResponse } from "../../../openapi.js"

import { runConnectorsRouteEffect } from "../route-errors.js"
import {
  checkConnectorConnectionHealthRequestSchema,
  connectorConnectionListQuerySchema,
  connectorConnectionListResponseSchema,
  connectorConnectionParamsSchema,
  connectorConnectionResponseSchema,
  connectorOrganizationQuerySchema,
  createConnectorConnectionRequestSchema,
} from "../schemas.js"

import {
  apiKeySecurity,
  connectorConflictResponse,
  connectorForbiddenResponse,
  connectorNotFoundResponse,
  connectorProviderFailureResponse,
  connectorUnexpectedFailureResponse,
  createConnectionPermissions,
  invalidBodyResponse,
  missingApiKeyResponse,
  readConnectionPermissions,
  updateConnectionPermissions,
  type ConnectorsRouteApp,
  type ConnectorsRouteRegistrationInput,
} from "./shared.js"

const createConnectionRoute = createRoute({
  method: "post",
  operationId: "createConnectorConnection",
  path: "/connections",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: createConnectorConnectionRequestSchema,
        },
      },
      required: true,
    },
  },
  responses: {
    201: jsonResponse("The created connector connection.", connectorConnectionResponseSchema),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: connectorForbiddenResponse,
    409: connectorConflictResponse,
    500: connectorUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Create a connector connection.",
  tags: ["Connectors"],
})

const listConnectionsRoute = createRoute({
  method: "get",
  operationId: "listConnectorConnections",
  path: "/connections",
  request: {
    query: connectorConnectionListQuerySchema,
  },
  responses: {
    200: jsonResponse(
      "Connector connections for the organization.",
      connectorConnectionListResponseSchema
    ),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: connectorForbiddenResponse,
    500: connectorUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "List connector connections.",
  tags: ["Connectors"],
})

const getConnectionRoute = createRoute({
  method: "get",
  operationId: "getConnectorConnection",
  path: "/connections/{connectionId}",
  request: {
    params: connectorConnectionParamsSchema,
    query: connectorOrganizationQuerySchema,
  },
  responses: {
    200: jsonResponse("The requested connector connection.", connectorConnectionResponseSchema),
    401: missingApiKeyResponse,
    403: connectorForbiddenResponse,
    404: connectorNotFoundResponse,
    500: connectorUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Get a connector connection.",
  tags: ["Connectors"],
})

const checkConnectionHealthRoute = createRoute({
  method: "post",
  operationId: "checkConnectorConnectionHealth",
  path: "/connections/{connectionId}/health-check",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: checkConnectorConnectionHealthRequestSchema,
        },
      },
      required: true,
    },
    params: connectorConnectionParamsSchema,
  },
  responses: {
    200: jsonResponse("The checked connector connection.", connectorConnectionResponseSchema),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: connectorForbiddenResponse,
    404: connectorNotFoundResponse,
    409: connectorConflictResponse,
    502: connectorProviderFailureResponse,
    500: connectorUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Check connector connection health.",
  tags: ["Connectors"],
})

export function registerConnectorConnectionRoutes(
  app: ConnectorsRouteApp,
  input: ConnectorsRouteRegistrationInput
) {
  app.openapi(
    {
      ...createConnectionRoute,
      middleware: requireApiKey({
        permissions: createConnectionPermissions,
        verifyApiKey: input.verifyApiKey,
      }),
    },
    async (c) => {
      return c.json(
        await runConnectorsRouteEffect(
          input.service.createConnectionEffect(getApiActor(c), c.req.valid("json"))
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...listConnectionsRoute,
      middleware: requireApiKey({
        permissions: readConnectionPermissions,
        verifyApiKey: input.verifyApiKey,
      }),
    },
    async (c) => {
      return c.json(
        await runConnectorsRouteEffect(
          input.service.listConnectionsEffect(getApiActor(c), c.req.valid("query"))
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...getConnectionRoute,
      middleware: requireApiKey({
        permissions: readConnectionPermissions,
        verifyApiKey: input.verifyApiKey,
      }),
    },
    async (c) => {
      const { connectionId } = c.req.valid("param")

      return c.json(
        await runConnectorsRouteEffect(
          input.service.getConnectionEffect(getApiActor(c), {
            connectionId,
            query: c.req.valid("query"),
          })
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...checkConnectionHealthRoute,
      middleware: requireApiKey({
        permissions: updateConnectionPermissions,
        verifyApiKey: input.verifyApiKey,
      }),
    },
    async (c) => {
      const { connectionId } = c.req.valid("param")

      return c.json(
        await runConnectorsRouteEffect(
          input.service.checkConnectionHealthEffect(getApiActor(c), {
            connectionId,
            values: c.req.valid("json"),
          })
        ),
        200
      )
    }
  )
}
