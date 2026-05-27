import { createRoute, OpenAPIHono } from "@hono/zod-openapi"

import {
  type ApiAuthVariables,
  type ApiKeyVerifier,
  getApiActor,
  requireApiKey,
} from "../../middleware/api-key-auth.js"
import { validationErrorHook } from "../../middleware/validation.js"
import { jsonContentType, jsonResponse } from "../../openapi.js"
import { errorResponseSchema } from "../../schemas.js"

import { runConnectorsRouteEffect } from "./route-errors.js"
import {
  checkConnectorConnectionHealthRequestSchema,
  connectorConnectionListQuerySchema,
  connectorConnectionListResponseSchema,
  connectorConnectionParamsSchema,
  connectorConnectionResponseSchema,
  connectorExternalResourceListQuerySchema,
  connectorExternalResourceListResponseSchema,
  connectorExternalResourceParamsSchema,
  connectorOrganizationQuerySchema,
  connectorSyncJobResponseSchema,
  createConnectorConnectionRequestSchema,
  fetchConnectorArtifactRequestSchema,
  fetchConnectorArtifactResponseSchema,
  materializeConnectorArtifactRequestSchema,
  materializeConnectorArtifactResponseSchema,
  startConnectorSyncRequestSchema,
} from "./schemas.js"
import { createConnectorsApiService, type ConnectorsApiService } from "./service.js"

type CreateConnectorsRoutesOptions = {
  readonly service?: ConnectorsApiService
  readonly verifyApiKey: ApiKeyVerifier
}

const apiKeySecurity = [
  {
    ApiKeyAuth: [],
  },
]
const createConnectionPermissions = {
  connector_connection: ["create"],
}
const readConnectionPermissions = {
  connector_connection: ["read"],
}
const updateConnectionPermissions = {
  connector_connection: ["update"],
}
const startSyncPermissions = {
  connector_external_resource: ["create"],
  connector_sync_job: ["create"],
}
const readExternalResourcePermissions = {
  connector_external_resource: ["read"],
}
const fetchArtifactPermissions = {
  connector_external_artifact: ["create"],
}
const materializeConnectorPermissions = {
  connector_external_artifact: ["create"],
  document_version: ["create"],
  storage_object: ["create"],
}

const missingApiKeyResponse = jsonResponse(
  "The request is missing a valid API key.",
  errorResponseSchema
)
const invalidBodyResponse = jsonResponse("The request body is invalid.", errorResponseSchema)
const connectorForbiddenResponse = jsonResponse(
  "The API key cannot access the requested organization.",
  errorResponseSchema
)
const connectorNotFoundResponse = jsonResponse(
  "The requested connector resource does not exist for the current organization.",
  errorResponseSchema
)
const connectorConflictResponse = jsonResponse(
  "The connector operation conflicts with the current resource state.",
  errorResponseSchema
)
const connectorProviderFailureResponse = jsonResponse(
  "The connector provider operation failed.",
  errorResponseSchema
)
const connectorUnexpectedFailureResponse = jsonResponse(
  "The connector operation failed unexpectedly.",
  errorResponseSchema
)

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
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: connectorForbiddenResponse,
    404: connectorNotFoundResponse,
    409: connectorConflictResponse,
    502: connectorProviderFailureResponse,
    500: connectorUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Fetch a connector artifact and materialize it as a connector-backed document version.",
  tags: ["Connectors"],
})

export function createConnectorsRoutes(options: CreateConnectorsRoutesOptions) {
  const app = new OpenAPIHono<{ Variables: ApiAuthVariables }>({
    defaultHook: validationErrorHook,
  })
  const service = options.service ?? createConnectorsApiService()

  app.openapi(
    {
      ...createConnectionRoute,
      middleware: requireApiKey({
        permissions: createConnectionPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      return c.json(
        await runConnectorsRouteEffect(
          service.createConnectionEffect(getApiActor(c), c.req.valid("json"))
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
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      return c.json(
        await runConnectorsRouteEffect(
          service.listConnectionsEffect(getApiActor(c), c.req.valid("query"))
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
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { connectionId } = c.req.valid("param")

      return c.json(
        await runConnectorsRouteEffect(
          service.getConnectionEffect(getApiActor(c), {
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
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { connectionId } = c.req.valid("param")

      return c.json(
        await runConnectorsRouteEffect(
          service.checkConnectionHealthEffect(getApiActor(c), {
            connectionId,
            values: c.req.valid("json"),
          })
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...startSyncRoute,
      middleware: requireApiKey({
        permissions: startSyncPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { connectionId } = c.req.valid("param")

      return c.json(
        await runConnectorsRouteEffect(
          service.startSyncEffect(getApiActor(c), {
            connectionId,
            values: c.req.valid("json"),
          })
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...listExternalResourcesRoute,
      middleware: requireApiKey({
        permissions: readExternalResourcePermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      return c.json(
        await runConnectorsRouteEffect(
          service.listExternalResourcesEffect(getApiActor(c), c.req.valid("query"))
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...fetchArtifactRoute,
      middleware: requireApiKey({
        permissions: fetchArtifactPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { externalResourceId } = c.req.valid("param")

      return c.json(
        await runConnectorsRouteEffect(
          service.fetchArtifactEffect(getApiActor(c), {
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
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { externalResourceId } = c.req.valid("param")

      return c.json(
        await runConnectorsRouteEffect(
          service.materializeArtifactEffect(getApiActor(c), {
            externalResourceId,
            values: c.req.valid("json"),
          })
        ),
        201
      )
    }
  )

  return app
}
