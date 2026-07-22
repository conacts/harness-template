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

import { runExportsRouteEffect } from "./route-errors.js"
import {
  completeExportRequestSchema,
  createExportRequestSchema,
  exportArtifactResponseSchema,
  exportListQuerySchema,
  exportListResponseSchema,
  exportOrganizationQuerySchema,
  exportParamsSchema,
  failExportRequestSchema,
} from "./schemas.js"
import { createExportsApiService, type ExportsApiService } from "./service.js"

type CreateExportRoutesOptions = {
  readonly service?: ExportsApiService
  readonly verifyApiKey: ApiKeyVerifier
}

const apiKeySecurity = [
  {
    ApiKeyAuth: [],
  },
]
const readExportPermissions = {
  organization: ["read"],
}
const writeExportPermissions = {
  organization: ["write"],
}
const updateExportPermissions = {
  ...writeExportPermissions,
  export_artifact: ["update"],
}

const missingApiKeyResponse = jsonResponse(
  "The request is missing a valid API key.",
  errorResponseSchema
)
const invalidBodyResponse = jsonResponse("The request body is invalid.", errorResponseSchema)
const exportForbiddenResponse = jsonResponse(
  "The API key cannot access the requested organization.",
  errorResponseSchema
)
const exportNotFoundResponse = jsonResponse(
  "The requested export artifact does not exist for the current organization.",
  errorResponseSchema
)
const exportSourceResourceNotFoundResponse = jsonResponse(
  "The requested export source resource does not exist for the current organization or workspace.",
  errorResponseSchema
)
const exportConflictResponse = jsonResponse(
  "The export operation conflicts with the current export state.",
  errorResponseSchema
)
const exportStorageFailureResponse = jsonResponse(
  "The export storage operation failed.",
  errorResponseSchema
)
const exportUnexpectedFailureResponse = jsonResponse(
  "The export operation failed unexpectedly.",
  errorResponseSchema
)

const createExportRoute = createRoute({
  method: "post",
  operationId: "createExport",
  path: "/",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: createExportRequestSchema,
        },
      },
      required: true,
    },
  },
  responses: {
    201: jsonResponse("The created export artifact.", exportArtifactResponseSchema),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: exportForbiddenResponse,
    404: exportSourceResourceNotFoundResponse,
    502: exportStorageFailureResponse,
    500: exportUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Render and store a JSON or Markdown export artifact.",
  tags: ["Exports"],
})

const listExportsRoute = createRoute({
  method: "get",
  operationId: "listExports",
  path: "/",
  request: {
    query: exportListQuerySchema,
  },
  responses: {
    200: jsonResponse("Export artifacts for the organization.", exportListResponseSchema),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: exportForbiddenResponse,
    500: exportUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "List export artifacts.",
  tags: ["Exports"],
})

const getExportRoute = createRoute({
  method: "get",
  operationId: "getExport",
  path: "/{exportId}",
  request: {
    params: exportParamsSchema,
    query: exportOrganizationQuerySchema,
  },
  responses: {
    200: jsonResponse("The requested export artifact.", exportArtifactResponseSchema),
    401: missingApiKeyResponse,
    403: exportForbiddenResponse,
    404: exportNotFoundResponse,
    500: exportUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Get an export artifact.",
  tags: ["Exports"],
})

const completeExportRoute = createRoute({
  method: "post",
  operationId: "completeExport",
  path: "/{exportId}/complete",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: completeExportRequestSchema,
        },
      },
      required: true,
    },
    params: exportParamsSchema,
  },
  responses: {
    200: jsonResponse("The completed export artifact.", exportArtifactResponseSchema),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: exportForbiddenResponse,
    404: exportNotFoundResponse,
    409: exportConflictResponse,
    500: exportUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Complete a pending export artifact.",
  tags: ["Exports"],
})

const failExportRoute = createRoute({
  method: "post",
  operationId: "failExport",
  path: "/{exportId}/fail",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: failExportRequestSchema,
        },
      },
      required: true,
    },
    params: exportParamsSchema,
  },
  responses: {
    200: jsonResponse("The failed export artifact.", exportArtifactResponseSchema),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: exportForbiddenResponse,
    404: exportNotFoundResponse,
    409: exportConflictResponse,
    500: exportUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Mark a pending export artifact failed.",
  tags: ["Exports"],
})

export function createExportRoutes(options: CreateExportRoutesOptions) {
  const app = new OpenAPIHono<{ Variables: ApiAuthVariables }>({
    defaultHook: validationErrorHook,
  })
  const service = options.service ?? createExportsApiService()

  app.openapi(
    {
      ...createExportRoute,
      middleware: requireApiKey({
        permissions: writeExportPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      return c.json(
        await runExportsRouteEffect(
          service.createExportEffect(getApiActor(c), c.req.valid("json"))
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...listExportsRoute,
      middleware: requireApiKey({
        permissions: readExportPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      return c.json(
        await runExportsRouteEffect(
          service.listExportsEffect(getApiActor(c), c.req.valid("query"))
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...getExportRoute,
      middleware: requireApiKey({
        permissions: readExportPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { exportId } = c.req.valid("param")

      return c.json(
        await runExportsRouteEffect(
          service.getExportEffect(getApiActor(c), {
            exportArtifactId: exportId,
            query: c.req.valid("query"),
          })
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...completeExportRoute,
      middleware: requireApiKey({
        permissions: updateExportPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { exportId } = c.req.valid("param")

      return c.json(
        await runExportsRouteEffect(
          service.completeExportEffect(getApiActor(c), {
            exportArtifactId: exportId,
            values: c.req.valid("json"),
          })
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...failExportRoute,
      middleware: requireApiKey({
        permissions: updateExportPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { exportId } = c.req.valid("param")

      return c.json(
        await runExportsRouteEffect(
          service.failExportEffect(getApiActor(c), {
            exportArtifactId: exportId,
            values: c.req.valid("json"),
          })
        ),
        200
      )
    }
  )

  return app
}
