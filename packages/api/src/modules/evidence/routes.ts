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

import { runEvidenceRouteEffect } from "./route-errors.js"
import {
  attachEvidenceCitationRequestSchema,
  createEvidenceClaimRequestSchema,
  evidenceCitationListQuerySchema,
  evidenceCitationListResponseSchema,
  evidenceCitationResponseSchema,
  evidenceClaimBundleResponseSchema,
  evidenceClaimListQuerySchema,
  evidenceClaimListResponseSchema,
  evidenceClaimParamsSchema,
  evidenceClaimResponseSchema,
  evidenceOrganizationQuerySchema,
  updateEvidenceSupportStatusRequestSchema,
} from "./schemas.js"
import { createEvidenceApiService, type EvidenceApiService } from "./service.js"

type CreateEvidenceRoutesOptions = {
  readonly service?: EvidenceApiService
  readonly verifyApiKey: ApiKeyVerifier
}

const apiKeySecurity = [
  {
    ApiKeyAuth: [],
  },
]
const readEvidencePermissions = {
  organization: ["read"],
}
const writeEvidencePermissions = {
  organization: ["write"],
}

const missingApiKeyResponse = jsonResponse(
  "The request is missing a valid API key.",
  errorResponseSchema
)
const invalidBodyResponse = jsonResponse("The request body is invalid.", errorResponseSchema)
const evidenceForbiddenResponse = jsonResponse(
  "The API key cannot access the requested organization.",
  errorResponseSchema
)
const evidenceNotFoundResponse = jsonResponse(
  "The requested evidence resource does not exist for the current organization.",
  errorResponseSchema
)
const evidenceUnexpectedFailureResponse = jsonResponse(
  "The evidence operation failed unexpectedly.",
  errorResponseSchema
)
const evidenceConflictResponse = jsonResponse(
  "The evidence operation conflicts with the current resource state.",
  errorResponseSchema
)

const createClaimRoute = createRoute({
  method: "post",
  operationId: "createEvidenceClaim",
  path: "/claims",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: createEvidenceClaimRequestSchema,
        },
      },
      required: true,
    },
  },
  responses: {
    201: jsonResponse("The created evidence claim.", evidenceClaimResponseSchema),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: evidenceForbiddenResponse,
    500: evidenceUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Create an evidence claim.",
  tags: ["Evidence"],
})

const listClaimsRoute = createRoute({
  method: "get",
  operationId: "listEvidenceClaims",
  path: "/claims",
  request: {
    query: evidenceClaimListQuerySchema,
  },
  responses: {
    200: jsonResponse("Evidence claims for the organization.", evidenceClaimListResponseSchema),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: evidenceForbiddenResponse,
    500: evidenceUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "List evidence claims.",
  tags: ["Evidence"],
})

const getClaimRoute = createRoute({
  method: "get",
  operationId: "getEvidenceClaim",
  path: "/claims/{evidenceClaimId}",
  request: {
    params: evidenceClaimParamsSchema,
    query: evidenceOrganizationQuerySchema,
  },
  responses: {
    200: jsonResponse("The requested evidence claim.", evidenceClaimResponseSchema),
    401: missingApiKeyResponse,
    403: evidenceForbiddenResponse,
    404: evidenceNotFoundResponse,
    500: evidenceUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Get an evidence claim.",
  tags: ["Evidence"],
})

const getClaimBundleRoute = createRoute({
  method: "get",
  operationId: "getEvidenceClaimBundle",
  path: "/claims/{evidenceClaimId}/bundle",
  request: {
    params: evidenceClaimParamsSchema,
    query: evidenceOrganizationQuerySchema,
  },
  responses: {
    200: jsonResponse("The requested evidence claim bundle.", evidenceClaimBundleResponseSchema),
    401: missingApiKeyResponse,
    403: evidenceForbiddenResponse,
    404: evidenceNotFoundResponse,
    500: evidenceUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Get an evidence claim with its citations.",
  tags: ["Evidence"],
})

const attachCitationRoute = createRoute({
  method: "post",
  operationId: "attachEvidenceCitation",
  path: "/claims/{evidenceClaimId}/citations",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: attachEvidenceCitationRequestSchema,
        },
      },
      required: true,
    },
    params: evidenceClaimParamsSchema,
  },
  responses: {
    201: jsonResponse("The attached evidence citation.", evidenceCitationResponseSchema),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: evidenceForbiddenResponse,
    409: evidenceConflictResponse,
    404: evidenceNotFoundResponse,
    500: evidenceUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Attach a citation to an evidence claim.",
  tags: ["Evidence"],
})

const listCitationsRoute = createRoute({
  method: "get",
  operationId: "listEvidenceCitations",
  path: "/claims/{evidenceClaimId}/citations",
  request: {
    params: evidenceClaimParamsSchema,
    query: evidenceCitationListQuerySchema,
  },
  responses: {
    200: jsonResponse("Evidence citations for the claim.", evidenceCitationListResponseSchema),
    401: missingApiKeyResponse,
    403: evidenceForbiddenResponse,
    404: evidenceNotFoundResponse,
    500: evidenceUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "List citations for an evidence claim.",
  tags: ["Evidence"],
})

const updateSupportStatusRoute = createRoute({
  method: "patch",
  operationId: "updateEvidenceSupportStatus",
  path: "/claims/{evidenceClaimId}/support-status",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: updateEvidenceSupportStatusRequestSchema,
        },
      },
      required: true,
    },
    params: evidenceClaimParamsSchema,
  },
  responses: {
    200: jsonResponse("The updated evidence claim.", evidenceClaimResponseSchema),
    400: invalidBodyResponse,
    401: missingApiKeyResponse,
    403: evidenceForbiddenResponse,
    409: evidenceConflictResponse,
    404: evidenceNotFoundResponse,
    500: evidenceUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Update an evidence claim support status.",
  tags: ["Evidence"],
})

export function createEvidenceRoutes(options: CreateEvidenceRoutesOptions) {
  const app = new OpenAPIHono<{ Variables: ApiAuthVariables }>({
    defaultHook: validationErrorHook,
  })
  const service = options.service ?? createEvidenceApiService()

  app.openapi(
    {
      ...createClaimRoute,
      middleware: requireApiKey({
        permissions: writeEvidencePermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      return c.json(
        await runEvidenceRouteEffect(
          service.createClaimEffect(getApiActor(c), c.req.valid("json"))
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...listClaimsRoute,
      middleware: requireApiKey({
        permissions: readEvidencePermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      return c.json(
        await runEvidenceRouteEffect(
          service.listClaimsEffect(getApiActor(c), c.req.valid("query"))
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...getClaimRoute,
      middleware: requireApiKey({
        permissions: readEvidencePermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { evidenceClaimId } = c.req.valid("param")

      return c.json(
        await runEvidenceRouteEffect(
          service.getClaimEffect(getApiActor(c), {
            evidenceClaimId,
            query: c.req.valid("query"),
          })
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...getClaimBundleRoute,
      middleware: requireApiKey({
        permissions: readEvidencePermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { evidenceClaimId } = c.req.valid("param")

      return c.json(
        await runEvidenceRouteEffect(
          service.getClaimBundleEffect(getApiActor(c), {
            evidenceClaimId,
            query: c.req.valid("query"),
          })
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...attachCitationRoute,
      middleware: requireApiKey({
        permissions: writeEvidencePermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { evidenceClaimId } = c.req.valid("param")

      return c.json(
        await runEvidenceRouteEffect(
          service.attachCitationEffect(getApiActor(c), {
            evidenceClaimId,
            values: c.req.valid("json"),
          })
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...listCitationsRoute,
      middleware: requireApiKey({
        permissions: readEvidencePermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { evidenceClaimId } = c.req.valid("param")

      return c.json(
        await runEvidenceRouteEffect(
          service.listCitationsEffect(getApiActor(c), {
            evidenceClaimId,
            query: c.req.valid("query"),
          })
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...updateSupportStatusRoute,
      middleware: requireApiKey({
        permissions: writeEvidencePermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { evidenceClaimId } = c.req.valid("param")

      return c.json(
        await runEvidenceRouteEffect(
          service.updateSupportStatusEffect(getApiActor(c), {
            evidenceClaimId,
            values: c.req.valid("json"),
          })
        ),
        200
      )
    }
  )

  return app
}
