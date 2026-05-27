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

import {
  createDocumentRequestSchema,
  createTextDocumentVersionRequestSchema,
  createUploadedTextDocumentVersionRequestSchema,
  documentChunkListQuerySchema,
  documentChunkListResponseSchema,
  documentParamsSchema,
  documentResponseSchema,
  documentVersionParamsSchema,
  documentVersionResponseSchema,
  finalizeUploadedTextDocumentVersionRequestSchema,
  parseStorageBackedTextDocumentVersionRequestSchema,
  parseUploadedTextDocumentVersionRequestSchema,
  parseTextDocumentVersionRequestSchema,
  parseTextDocumentVersionResponseSchema,
  reserveTextDocumentUploadRequestSchema,
  reserveTextDocumentUploadResponseSchema,
  uploadedTextDocumentVersionResponseSchema,
} from "./schemas.js"
import { createDocumentsApiService, type DocumentsApiService } from "./service.js"
import { runDocumentsRouteEffect } from "./route-errors.js"

type CreateDocumentRoutesOptions = {
  readonly service?: DocumentsApiService
  readonly verifyApiKey: ApiKeyVerifier
}

const apiKeySecurity = [
  {
    ApiKeyAuth: [],
  },
]
const readDocumentPermissions = {
  organization: ["read"],
}
const writeDocumentPermissions = {
  organization: ["write"],
}
const parseDocumentVersionPermissions = {
  document_version: ["parse"],
}

const missingApiKeyResponse = jsonResponse(
  "The request is missing a valid API key.",
  errorResponseSchema
)
const invalidBodyResponse = jsonResponse("The request body is invalid.", errorResponseSchema)
const documentForbiddenResponse = jsonResponse(
  "The API key cannot access the requested organization.",
  errorResponseSchema
)
const documentNotFoundResponse = jsonResponse(
  "The requested document or storage resource does not exist for the current organization.",
  errorResponseSchema
)
const documentStateConflictResponse = jsonResponse(
  "The requested document transition conflicts with current document state.",
  errorResponseSchema
)
const documentUnexpectedFailureResponse = jsonResponse(
  "The document operation failed unexpectedly.",
  errorResponseSchema
)

const createDocumentRoute = createRoute({
  method: "post",
  operationId: "createDocument",
  path: "/",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: createDocumentRequestSchema,
        },
      },
      required: true,
    },
  },
  responses: {
    201: jsonResponse("The created document.", documentResponseSchema),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: documentForbiddenResponse,
    500: documentUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Create a document shell for pasted text.",
  tags: ["Documents"],
})

const createTextVersionRoute = createRoute({
  method: "post",
  operationId: "createTextDocumentVersion",
  path: "/{documentId}/versions/text",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: createTextDocumentVersionRequestSchema,
        },
      },
      required: true,
    },
    params: documentParamsSchema,
  },
  responses: {
    201: jsonResponse("The created text document version.", documentVersionResponseSchema),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: documentForbiddenResponse,
    404: documentNotFoundResponse,
    500: documentUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Create a text document version.",
  tags: ["Documents"],
})

const reserveTextUploadRoute = createRoute({
  method: "post",
  operationId: "reserveTextDocumentUpload",
  path: "/{documentId}/versions/uploads/text/reserve",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: reserveTextDocumentUploadRequestSchema,
        },
      },
      required: true,
    },
    params: documentParamsSchema,
  },
  responses: {
    201: jsonResponse(
      "The reserved text-family upload storage object.",
      reserveTextDocumentUploadResponseSchema
    ),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: documentForbiddenResponse,
    404: documentNotFoundResponse,
    500: documentUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Reserve storage metadata for an uploaded text, Markdown, or CSV document version.",
  tags: ["Documents"],
})

const createUploadedTextVersionRoute = createRoute({
  method: "post",
  operationId: "createUploadedTextDocumentVersion",
  path: "/{documentId}/versions/uploads/text",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: createUploadedTextDocumentVersionRequestSchema,
        },
      },
      required: true,
    },
    params: documentParamsSchema,
  },
  responses: {
    201: jsonResponse(
      "The created upload-backed text-family document version.",
      uploadedTextDocumentVersionResponseSchema
    ),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: documentForbiddenResponse,
    404: documentNotFoundResponse,
    500: documentUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Create a text, Markdown, or CSV document version backed by storage content.",
  tags: ["Documents"],
})

const finalizeUploadedTextVersionRoute = createRoute({
  method: "post",
  operationId: "finalizeUploadedTextDocumentVersion",
  path: "/{documentId}/versions/uploads/text/finalize",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: finalizeUploadedTextDocumentVersionRequestSchema,
        },
      },
      required: true,
    },
    params: documentParamsSchema,
  },
  responses: {
    201: jsonResponse(
      "The finalized upload-backed text-family document version.",
      uploadedTextDocumentVersionResponseSchema
    ),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: documentForbiddenResponse,
    404: documentNotFoundResponse,
    500: documentUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary:
    "Finalize an available uploaded text, Markdown, or CSV storage object as a document version.",
  tags: ["Documents"],
})

const parseTextVersionRoute = createRoute({
  method: "post",
  operationId: "parseTextDocumentVersion",
  path: "/versions/{documentVersionId}/parse/text",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: parseTextDocumentVersionRequestSchema,
        },
      },
      required: true,
    },
    params: documentVersionParamsSchema,
  },
  responses: {
    200: jsonResponse(
      "The completed parse run and chunks.",
      parseTextDocumentVersionResponseSchema
    ),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: documentForbiddenResponse,
    404: documentNotFoundResponse,
    409: documentStateConflictResponse,
    500: documentUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Parse a text document version.",
  tags: ["Documents"],
})

const parseUploadedTextVersionRoute = createRoute({
  method: "post",
  operationId: "parseUploadedTextDocumentVersion",
  path: "/versions/{documentVersionId}/parse/uploaded-text",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: parseUploadedTextDocumentVersionRequestSchema,
        },
      },
      required: true,
    },
    params: documentVersionParamsSchema,
  },
  responses: {
    200: jsonResponse(
      "The completed uploaded text-family parse run and chunks.",
      parseTextDocumentVersionResponseSchema
    ),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: documentForbiddenResponse,
    404: documentNotFoundResponse,
    409: documentStateConflictResponse,
    500: documentUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Parse an upload-backed text, Markdown, or CSV document version.",
  tags: ["Documents"],
})

const parseStorageBackedTextVersionRoute = createRoute({
  method: "post",
  operationId: "parseStorageBackedTextDocumentVersion",
  path: "/versions/{documentVersionId}/parse/storage-backed-text",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: parseStorageBackedTextDocumentVersionRequestSchema,
        },
      },
      required: true,
    },
    params: documentVersionParamsSchema,
  },
  responses: {
    200: jsonResponse(
      "The completed storage-backed text-family parse run and chunks.",
      parseTextDocumentVersionResponseSchema
    ),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: documentForbiddenResponse,
    404: documentNotFoundResponse,
    409: documentStateConflictResponse,
    500: documentUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Parse a storage-backed upload or connector text, Markdown, or CSV document version.",
  tags: ["Documents"],
})

const listVersionChunksRoute = createRoute({
  method: "get",
  operationId: "listDocumentVersionChunks",
  path: "/versions/{documentVersionId}/chunks",
  request: {
    params: documentVersionParamsSchema,
    query: documentChunkListQuerySchema,
  },
  responses: {
    200: jsonResponse("Chunks for a document version.", documentChunkListResponseSchema),
    401: missingApiKeyResponse,
    403: documentForbiddenResponse,
    404: documentNotFoundResponse,
    500: documentUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "List chunks for a document version.",
  tags: ["Documents"],
})

export function createDocumentRoutes(options: CreateDocumentRoutesOptions) {
  const app = new OpenAPIHono<{ Variables: ApiAuthVariables }>({
    defaultHook: validationErrorHook,
  })
  const service = options.service ?? createDocumentsApiService()

  app.openapi(
    {
      ...createDocumentRoute,
      middleware: requireApiKey({
        permissions: writeDocumentPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      return c.json(
        await runDocumentsRouteEffect(
          service.createDocumentEffect(getApiActor(c), c.req.valid("json"))
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...createTextVersionRoute,
      middleware: requireApiKey({
        permissions: writeDocumentPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { documentId } = c.req.valid("param")

      return c.json(
        await runDocumentsRouteEffect(
          service.createTextVersionEffect(getApiActor(c), {
            documentId,
            values: c.req.valid("json"),
          })
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...reserveTextUploadRoute,
      middleware: requireApiKey({
        permissions: writeDocumentPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { documentId } = c.req.valid("param")

      return c.json(
        await runDocumentsRouteEffect(
          service.reserveTextUploadEffect(getApiActor(c), {
            documentId,
            values: c.req.valid("json"),
          })
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...createUploadedTextVersionRoute,
      middleware: requireApiKey({
        permissions: writeDocumentPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { documentId } = c.req.valid("param")

      return c.json(
        await runDocumentsRouteEffect(
          service.createUploadedTextVersionEffect(getApiActor(c), {
            documentId,
            values: c.req.valid("json"),
          })
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...finalizeUploadedTextVersionRoute,
      middleware: requireApiKey({
        permissions: writeDocumentPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { documentId } = c.req.valid("param")

      return c.json(
        await runDocumentsRouteEffect(
          service.finalizeUploadedTextVersionEffect(getApiActor(c), {
            documentId,
            values: c.req.valid("json"),
          })
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...parseTextVersionRoute,
      middleware: requireApiKey({
        permissions: writeDocumentPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { documentVersionId } = c.req.valid("param")

      return c.json(
        await runDocumentsRouteEffect(
          service.parseTextVersionEffect(getApiActor(c), {
            documentVersionId,
            values: c.req.valid("json"),
          })
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...parseUploadedTextVersionRoute,
      middleware: requireApiKey({
        permissions: writeDocumentPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { documentVersionId } = c.req.valid("param")

      return c.json(
        await runDocumentsRouteEffect(
          service.parseUploadedTextVersionEffect(getApiActor(c), {
            documentVersionId,
            values: c.req.valid("json"),
          })
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...parseStorageBackedTextVersionRoute,
      middleware: requireApiKey({
        permissions: parseDocumentVersionPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { documentVersionId } = c.req.valid("param")

      return c.json(
        await runDocumentsRouteEffect(
          service.parseStorageBackedTextVersionEffect(getApiActor(c), {
            documentVersionId,
            values: c.req.valid("json"),
          })
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...listVersionChunksRoute,
      middleware: requireApiKey({
        permissions: readDocumentPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { documentVersionId } = c.req.valid("param")

      return c.json(
        await runDocumentsRouteEffect(
          service.listChunksEffect(getApiActor(c), {
            documentVersionId,
            query: c.req.valid("query"),
          })
        ),
        200
      )
    }
  )

  return app
}
