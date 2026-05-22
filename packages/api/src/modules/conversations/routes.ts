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

import { runConversationsRouteEffect } from "./route-errors.js"
import {
  addConversationParticipantRequestSchema,
  attachConversationResourceRequestSchema,
  completeConversationStreamRequestSchema,
  conversationAttachmentResponseSchema,
  conversationCitationResponseSchema,
  conversationListQuerySchema,
  conversationListResponseSchema,
  conversationMessageListResponseSchema,
  conversationMessageResponseSchema,
  conversationParticipantResponseSchema,
  conversationParamsSchema,
  conversationResponseSchema,
  conversationStreamParamsSchema,
  conversationStreamResponseSchema,
  createConversationRequestSchema,
  failConversationStreamRequestSchema,
  postConversationMessageRequestSchema,
  recordConversationCitationRequestSchema,
  startConversationStreamRequestSchema,
} from "./schemas.js"
import { createConversationsApiService, type ConversationsApiService } from "./service.js"

type CreateConversationRoutesOptions = {
  readonly service?: ConversationsApiService
  readonly verifyApiKey: ApiKeyVerifier
}

const apiKeySecurity = [
  {
    ApiKeyAuth: [],
  },
]
const readConversationPermissions = {
  organization: ["read"],
}
const writeConversationPermissions = {
  organization: ["write"],
}

const missingApiKeyResponse = jsonResponse(
  "The request is missing a valid API key.",
  errorResponseSchema
)
const invalidRequestResponse = jsonResponse("The request is invalid.", errorResponseSchema)
const conversationForbiddenResponse = jsonResponse(
  "The API key cannot access organization-scoped conversations.",
  errorResponseSchema
)
const conversationNotFoundResponse = jsonResponse(
  "The requested conversation resource does not exist for the current organization.",
  errorResponseSchema
)
const conversationStateConflictResponse = jsonResponse(
  "The requested conversation transition conflicts with current conversation state.",
  errorResponseSchema
)
const conversationUnexpectedFailureResponse = jsonResponse(
  "The conversation operation failed unexpectedly.",
  errorResponseSchema
)

const createConversationRoute = createRoute({
  method: "post",
  operationId: "createConversation",
  path: "/",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: createConversationRequestSchema,
        },
      },
      required: true,
    },
  },
  responses: {
    201: jsonResponse("The created conversation.", conversationResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: conversationForbiddenResponse,
    500: conversationUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Create an AI conversation in the API key organization.",
  tags: ["Conversations"],
})

const listConversationsRoute = createRoute({
  method: "get",
  operationId: "listConversations",
  path: "/",
  request: {
    query: conversationListQuerySchema,
  },
  responses: {
    200: jsonResponse(
      "Conversations for the API key organization.",
      conversationListResponseSchema
    ),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: conversationForbiddenResponse,
    500: conversationUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "List conversations for the API key organization.",
  tags: ["Conversations"],
})

const getConversationRoute = createRoute({
  method: "get",
  operationId: "getConversation",
  path: "/{conversationId}",
  request: {
    params: conversationParamsSchema,
  },
  responses: {
    200: jsonResponse("The requested conversation.", conversationResponseSchema),
    401: missingApiKeyResponse,
    403: conversationForbiddenResponse,
    404: conversationNotFoundResponse,
    500: conversationUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Get a conversation by ID.",
  tags: ["Conversations"],
})

const archiveConversationRoute = createRoute({
  method: "post",
  operationId: "archiveConversation",
  path: "/{conversationId}/archive",
  request: {
    params: conversationParamsSchema,
  },
  responses: {
    200: jsonResponse("The archived conversation.", conversationResponseSchema),
    401: missingApiKeyResponse,
    403: conversationForbiddenResponse,
    404: conversationNotFoundResponse,
    409: conversationStateConflictResponse,
    500: conversationUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Archive a conversation.",
  tags: ["Conversations"],
})

const addConversationParticipantRoute = createRoute({
  method: "post",
  operationId: "addConversationParticipant",
  path: "/{conversationId}/participants",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: addConversationParticipantRequestSchema,
        },
      },
      required: true,
    },
    params: conversationParamsSchema,
  },
  responses: {
    201: jsonResponse("The added conversation participant.", conversationParticipantResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: conversationForbiddenResponse,
    404: conversationNotFoundResponse,
    409: conversationStateConflictResponse,
    500: conversationUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Add a participant to a conversation.",
  tags: ["Conversations"],
})

const postConversationMessageRoute = createRoute({
  method: "post",
  operationId: "postConversationMessage",
  path: "/{conversationId}/messages",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: postConversationMessageRequestSchema,
        },
      },
      required: true,
    },
    params: conversationParamsSchema,
  },
  responses: {
    201: jsonResponse("The posted conversation message.", conversationMessageResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: conversationForbiddenResponse,
    404: conversationNotFoundResponse,
    409: conversationStateConflictResponse,
    500: conversationUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Post an immutable message to a conversation.",
  tags: ["Conversations"],
})

const listConversationMessagesRoute = createRoute({
  method: "get",
  operationId: "listConversationMessages",
  path: "/{conversationId}/messages",
  request: {
    params: conversationParamsSchema,
  },
  responses: {
    200: jsonResponse(
      "Messages for the requested conversation.",
      conversationMessageListResponseSchema
    ),
    401: missingApiKeyResponse,
    403: conversationForbiddenResponse,
    404: conversationNotFoundResponse,
    500: conversationUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "List messages in transcript order.",
  tags: ["Conversations"],
})

const recordConversationCitationRoute = createRoute({
  method: "post",
  operationId: "recordConversationCitation",
  path: "/{conversationId}/citations",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: recordConversationCitationRequestSchema,
        },
      },
      required: true,
    },
    params: conversationParamsSchema,
  },
  responses: {
    201: jsonResponse("The recorded message citation.", conversationCitationResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: conversationForbiddenResponse,
    404: conversationNotFoundResponse,
    409: conversationStateConflictResponse,
    500: conversationUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Record a citation for a conversation message.",
  tags: ["Conversations"],
})

const attachConversationResourceRoute = createRoute({
  method: "post",
  operationId: "attachConversationResource",
  path: "/{conversationId}/attachments",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: attachConversationResourceRequestSchema,
        },
      },
      required: true,
    },
    params: conversationParamsSchema,
  },
  responses: {
    201: jsonResponse("The attached conversation resource.", conversationAttachmentResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: conversationForbiddenResponse,
    404: conversationNotFoundResponse,
    409: conversationStateConflictResponse,
    500: conversationUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Attach a resource to a conversation message.",
  tags: ["Conversations"],
})

const startConversationStreamRoute = createRoute({
  method: "post",
  operationId: "startConversationStream",
  path: "/{conversationId}/streams",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: startConversationStreamRequestSchema,
        },
      },
      required: true,
    },
    params: conversationParamsSchema,
  },
  responses: {
    201: jsonResponse("The started conversation stream.", conversationStreamResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: conversationForbiddenResponse,
    404: conversationNotFoundResponse,
    409: conversationStateConflictResponse,
    500: conversationUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Start a mutable conversation stream.",
  tags: ["Conversations"],
})

const completeConversationStreamRoute = createRoute({
  method: "post",
  operationId: "completeConversationStream",
  path: "/{conversationId}/streams/{streamId}/complete",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: completeConversationStreamRequestSchema,
        },
      },
      required: true,
    },
    params: conversationStreamParamsSchema,
  },
  responses: {
    200: jsonResponse("The completed conversation stream.", conversationStreamResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: conversationForbiddenResponse,
    404: conversationNotFoundResponse,
    409: conversationStateConflictResponse,
    500: conversationUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Complete a conversation stream with an immutable assistant message.",
  tags: ["Conversations"],
})

const failConversationStreamRoute = createRoute({
  method: "post",
  operationId: "failConversationStream",
  path: "/{conversationId}/streams/{streamId}/fail",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: failConversationStreamRequestSchema,
        },
      },
      required: true,
    },
    params: conversationStreamParamsSchema,
  },
  responses: {
    200: jsonResponse("The failed conversation stream.", conversationStreamResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: conversationForbiddenResponse,
    404: conversationNotFoundResponse,
    409: conversationStateConflictResponse,
    500: conversationUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Fail a conversation stream.",
  tags: ["Conversations"],
})

const cancelConversationStreamRoute = createRoute({
  method: "post",
  operationId: "cancelConversationStream",
  path: "/{conversationId}/streams/{streamId}/cancel",
  request: {
    params: conversationStreamParamsSchema,
  },
  responses: {
    200: jsonResponse("The canceled conversation stream.", conversationStreamResponseSchema),
    401: missingApiKeyResponse,
    403: conversationForbiddenResponse,
    404: conversationNotFoundResponse,
    409: conversationStateConflictResponse,
    500: conversationUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Cancel a conversation stream.",
  tags: ["Conversations"],
})

export function createConversationRoutes(options: CreateConversationRoutesOptions) {
  const app = new OpenAPIHono<{ Variables: ApiAuthVariables }>({
    defaultHook: validationErrorHook,
  })
  const service = options.service ?? createConversationsApiService()

  app.openapi(
    {
      ...createConversationRoute,
      middleware: requireApiKey({
        permissions: writeConversationPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      return c.json(
        await runConversationsRouteEffect(
          service.createConversationEffect(getApiActor(c), c.req.valid("json"))
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...listConversationsRoute,
      middleware: requireApiKey({
        permissions: readConversationPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      return c.json(
        await runConversationsRouteEffect(
          service.listConversationsEffect(getApiActor(c), c.req.valid("query"))
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...getConversationRoute,
      middleware: requireApiKey({
        permissions: readConversationPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { conversationId } = c.req.valid("param")

      return c.json(
        await runConversationsRouteEffect(
          service.getConversationEffect(getApiActor(c), {
            conversationId,
          })
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...archiveConversationRoute,
      middleware: requireApiKey({
        permissions: writeConversationPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { conversationId } = c.req.valid("param")

      return c.json(
        await runConversationsRouteEffect(
          service.archiveConversationEffect(getApiActor(c), {
            conversationId,
          })
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...addConversationParticipantRoute,
      middleware: requireApiKey({
        permissions: writeConversationPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { conversationId } = c.req.valid("param")

      return c.json(
        await runConversationsRouteEffect(
          service.addParticipantEffect(getApiActor(c), {
            conversationId,
            values: c.req.valid("json"),
          })
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...postConversationMessageRoute,
      middleware: requireApiKey({
        permissions: writeConversationPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { conversationId } = c.req.valid("param")

      return c.json(
        await runConversationsRouteEffect(
          service.postMessageEffect(getApiActor(c), {
            conversationId,
            values: c.req.valid("json"),
          })
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...listConversationMessagesRoute,
      middleware: requireApiKey({
        permissions: readConversationPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { conversationId } = c.req.valid("param")

      return c.json(
        await runConversationsRouteEffect(
          service.listMessagesEffect(getApiActor(c), {
            conversationId,
          })
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...attachConversationResourceRoute,
      middleware: requireApiKey({
        permissions: writeConversationPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { conversationId } = c.req.valid("param")

      return c.json(
        await runConversationsRouteEffect(
          service.attachResourceEffect(getApiActor(c), {
            conversationId,
            values: c.req.valid("json"),
          })
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...recordConversationCitationRoute,
      middleware: requireApiKey({
        permissions: writeConversationPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { conversationId } = c.req.valid("param")

      return c.json(
        await runConversationsRouteEffect(
          service.recordCitationEffect(getApiActor(c), {
            conversationId,
            values: c.req.valid("json"),
          })
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...startConversationStreamRoute,
      middleware: requireApiKey({
        permissions: writeConversationPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { conversationId } = c.req.valid("param")

      return c.json(
        await runConversationsRouteEffect(
          service.startStreamEffect(getApiActor(c), {
            conversationId,
            values: c.req.valid("json"),
          })
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...completeConversationStreamRoute,
      middleware: requireApiKey({
        permissions: writeConversationPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { conversationId, streamId } = c.req.valid("param")

      return c.json(
        await runConversationsRouteEffect(
          service.completeStreamEffect(getApiActor(c), {
            conversationId,
            streamId,
            values: c.req.valid("json"),
          })
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...failConversationStreamRoute,
      middleware: requireApiKey({
        permissions: writeConversationPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { conversationId, streamId } = c.req.valid("param")

      return c.json(
        await runConversationsRouteEffect(
          service.failStreamEffect(getApiActor(c), {
            conversationId,
            streamId,
            values: c.req.valid("json"),
          })
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...cancelConversationStreamRoute,
      middleware: requireApiKey({
        permissions: writeConversationPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { conversationId, streamId } = c.req.valid("param")

      return c.json(
        await runConversationsRouteEffect(
          service.cancelStreamEffect(getApiActor(c), {
            conversationId,
            streamId,
          })
        ),
        200
      )
    }
  )

  return app
}
