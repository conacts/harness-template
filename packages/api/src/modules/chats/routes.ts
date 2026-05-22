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

import { runChatsRouteEffect } from "./route-errors.js"
import {
  addChatParticipantRequestSchema,
  attachChatResourceRequestSchema,
  completeChatStreamRequestSchema,
  chatAttachmentResponseSchema,
  chatCitationResponseSchema,
  chatListQuerySchema,
  chatListResponseSchema,
  chatMessageListResponseSchema,
  chatMessageResponseSchema,
  chatParticipantResponseSchema,
  chatParamsSchema,
  chatResponseSchema,
  chatStreamParamsSchema,
  chatStreamResponseSchema,
  createChatRequestSchema,
  failChatStreamRequestSchema,
  postChatMessageRequestSchema,
  recordChatCitationRequestSchema,
  startChatStreamRequestSchema,
} from "./schemas.js"
import { createChatsApiService, type ChatsApiService } from "./service.js"

type CreateChatRoutesOptions = {
  readonly service?: ChatsApiService
  readonly verifyApiKey: ApiKeyVerifier
}

const apiKeySecurity = [
  {
    ApiKeyAuth: [],
  },
]
const readChatPermissions = {
  organization: ["read"],
}
const writeChatPermissions = {
  organization: ["write"],
}

const missingApiKeyResponse = jsonResponse(
  "The request is missing a valid API key.",
  errorResponseSchema
)
const invalidRequestResponse = jsonResponse("The request is invalid.", errorResponseSchema)
const chatForbiddenResponse = jsonResponse(
  "The API key cannot access organization-scoped chats.",
  errorResponseSchema
)
const chatNotFoundResponse = jsonResponse(
  "The requested chat resource does not exist for the current organization.",
  errorResponseSchema
)
const chatStateConflictResponse = jsonResponse(
  "The requested chat transition conflicts with current chat state.",
  errorResponseSchema
)
const chatUnexpectedFailureResponse = jsonResponse(
  "The chat operation failed unexpectedly.",
  errorResponseSchema
)

const createChatRoute = createRoute({
  method: "post",
  operationId: "createChat",
  path: "/",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: createChatRequestSchema,
        },
      },
      required: true,
    },
  },
  responses: {
    201: jsonResponse("The created chat.", chatResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: chatForbiddenResponse,
    500: chatUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Create an AI chat in the API key organization.",
  tags: ["Chats"],
})

const listChatsRoute = createRoute({
  method: "get",
  operationId: "listChats",
  path: "/",
  request: {
    query: chatListQuerySchema,
  },
  responses: {
    200: jsonResponse("Chats for the API key organization.", chatListResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: chatForbiddenResponse,
    500: chatUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "List chats for the API key organization.",
  tags: ["Chats"],
})

const getChatRoute = createRoute({
  method: "get",
  operationId: "getChat",
  path: "/{chatId}",
  request: {
    params: chatParamsSchema,
  },
  responses: {
    200: jsonResponse("The requested chat.", chatResponseSchema),
    401: missingApiKeyResponse,
    403: chatForbiddenResponse,
    404: chatNotFoundResponse,
    500: chatUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Get a chat by ID.",
  tags: ["Chats"],
})

const archiveChatRoute = createRoute({
  method: "post",
  operationId: "archiveChat",
  path: "/{chatId}/archive",
  request: {
    params: chatParamsSchema,
  },
  responses: {
    200: jsonResponse("The archived chat.", chatResponseSchema),
    401: missingApiKeyResponse,
    403: chatForbiddenResponse,
    404: chatNotFoundResponse,
    409: chatStateConflictResponse,
    500: chatUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Archive a chat.",
  tags: ["Chats"],
})

const addChatParticipantRoute = createRoute({
  method: "post",
  operationId: "addChatParticipant",
  path: "/{chatId}/participants",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: addChatParticipantRequestSchema,
        },
      },
      required: true,
    },
    params: chatParamsSchema,
  },
  responses: {
    201: jsonResponse("The added chat participant.", chatParticipantResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: chatForbiddenResponse,
    404: chatNotFoundResponse,
    409: chatStateConflictResponse,
    500: chatUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Add a participant to a chat.",
  tags: ["Chats"],
})

const postChatMessageRoute = createRoute({
  method: "post",
  operationId: "postChatMessage",
  path: "/{chatId}/messages",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: postChatMessageRequestSchema,
        },
      },
      required: true,
    },
    params: chatParamsSchema,
  },
  responses: {
    201: jsonResponse("The posted chat message.", chatMessageResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: chatForbiddenResponse,
    404: chatNotFoundResponse,
    409: chatStateConflictResponse,
    500: chatUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Post an immutable message to a chat.",
  tags: ["Chats"],
})

const listChatMessagesRoute = createRoute({
  method: "get",
  operationId: "listChatMessages",
  path: "/{chatId}/messages",
  request: {
    params: chatParamsSchema,
  },
  responses: {
    200: jsonResponse("Messages for the requested chat.", chatMessageListResponseSchema),
    401: missingApiKeyResponse,
    403: chatForbiddenResponse,
    404: chatNotFoundResponse,
    500: chatUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "List messages in transcript order.",
  tags: ["Chats"],
})

const recordChatCitationRoute = createRoute({
  method: "post",
  operationId: "recordChatCitation",
  path: "/{chatId}/citations",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: recordChatCitationRequestSchema,
        },
      },
      required: true,
    },
    params: chatParamsSchema,
  },
  responses: {
    201: jsonResponse("The recorded message citation.", chatCitationResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: chatForbiddenResponse,
    404: chatNotFoundResponse,
    409: chatStateConflictResponse,
    500: chatUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Record a citation for a chat message.",
  tags: ["Chats"],
})

const attachChatResourceRoute = createRoute({
  method: "post",
  operationId: "attachChatResource",
  path: "/{chatId}/attachments",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: attachChatResourceRequestSchema,
        },
      },
      required: true,
    },
    params: chatParamsSchema,
  },
  responses: {
    201: jsonResponse("The attached chat resource.", chatAttachmentResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: chatForbiddenResponse,
    404: chatNotFoundResponse,
    409: chatStateConflictResponse,
    500: chatUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Attach a resource to a chat message.",
  tags: ["Chats"],
})

const startChatStreamRoute = createRoute({
  method: "post",
  operationId: "startChatStream",
  path: "/{chatId}/streams",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: startChatStreamRequestSchema,
        },
      },
      required: true,
    },
    params: chatParamsSchema,
  },
  responses: {
    201: jsonResponse("The started chat stream.", chatStreamResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: chatForbiddenResponse,
    404: chatNotFoundResponse,
    409: chatStateConflictResponse,
    500: chatUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Start a mutable chat stream.",
  tags: ["Chats"],
})

const completeChatStreamRoute = createRoute({
  method: "post",
  operationId: "completeChatStream",
  path: "/{chatId}/streams/{streamId}/complete",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: completeChatStreamRequestSchema,
        },
      },
      required: true,
    },
    params: chatStreamParamsSchema,
  },
  responses: {
    200: jsonResponse("The completed chat stream.", chatStreamResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: chatForbiddenResponse,
    404: chatNotFoundResponse,
    409: chatStateConflictResponse,
    500: chatUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Complete a chat stream with an immutable assistant message.",
  tags: ["Chats"],
})

const failChatStreamRoute = createRoute({
  method: "post",
  operationId: "failChatStream",
  path: "/{chatId}/streams/{streamId}/fail",
  request: {
    body: {
      content: {
        [jsonContentType]: {
          schema: failChatStreamRequestSchema,
        },
      },
      required: true,
    },
    params: chatStreamParamsSchema,
  },
  responses: {
    200: jsonResponse("The failed chat stream.", chatStreamResponseSchema),
    400: invalidRequestResponse,
    401: missingApiKeyResponse,
    403: chatForbiddenResponse,
    404: chatNotFoundResponse,
    409: chatStateConflictResponse,
    500: chatUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Fail a chat stream.",
  tags: ["Chats"],
})

const cancelChatStreamRoute = createRoute({
  method: "post",
  operationId: "cancelChatStream",
  path: "/{chatId}/streams/{streamId}/cancel",
  request: {
    params: chatStreamParamsSchema,
  },
  responses: {
    200: jsonResponse("The canceled chat stream.", chatStreamResponseSchema),
    401: missingApiKeyResponse,
    403: chatForbiddenResponse,
    404: chatNotFoundResponse,
    409: chatStateConflictResponse,
    500: chatUnexpectedFailureResponse,
  },
  security: apiKeySecurity,
  summary: "Cancel a chat stream.",
  tags: ["Chats"],
})

export function createChatRoutes(options: CreateChatRoutesOptions) {
  const app = new OpenAPIHono<{ Variables: ApiAuthVariables }>({
    defaultHook: validationErrorHook,
  })
  const service = options.service ?? createChatsApiService()

  app.openapi(
    {
      ...createChatRoute,
      middleware: requireApiKey({
        permissions: writeChatPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      return c.json(
        await runChatsRouteEffect(service.createChatEffect(getApiActor(c), c.req.valid("json"))),
        201
      )
    }
  )

  app.openapi(
    {
      ...listChatsRoute,
      middleware: requireApiKey({
        permissions: readChatPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      return c.json(
        await runChatsRouteEffect(service.listChatsEffect(getApiActor(c), c.req.valid("query"))),
        200
      )
    }
  )

  app.openapi(
    {
      ...getChatRoute,
      middleware: requireApiKey({
        permissions: readChatPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { chatId } = c.req.valid("param")

      return c.json(
        await runChatsRouteEffect(
          service.getChatEffect(getApiActor(c), {
            chatId,
          })
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...archiveChatRoute,
      middleware: requireApiKey({
        permissions: writeChatPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { chatId } = c.req.valid("param")

      return c.json(
        await runChatsRouteEffect(
          service.archiveChatEffect(getApiActor(c), {
            chatId,
          })
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...addChatParticipantRoute,
      middleware: requireApiKey({
        permissions: writeChatPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { chatId } = c.req.valid("param")

      return c.json(
        await runChatsRouteEffect(
          service.addParticipantEffect(getApiActor(c), {
            chatId,
            values: c.req.valid("json"),
          })
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...postChatMessageRoute,
      middleware: requireApiKey({
        permissions: writeChatPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { chatId } = c.req.valid("param")

      return c.json(
        await runChatsRouteEffect(
          service.postMessageEffect(getApiActor(c), {
            chatId,
            values: c.req.valid("json"),
          })
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...listChatMessagesRoute,
      middleware: requireApiKey({
        permissions: readChatPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { chatId } = c.req.valid("param")

      return c.json(
        await runChatsRouteEffect(
          service.listMessagesEffect(getApiActor(c), {
            chatId,
          })
        ),
        200
      )
    }
  )

  app.openapi(
    {
      ...attachChatResourceRoute,
      middleware: requireApiKey({
        permissions: writeChatPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { chatId } = c.req.valid("param")

      return c.json(
        await runChatsRouteEffect(
          service.attachResourceEffect(getApiActor(c), {
            chatId,
            values: c.req.valid("json"),
          })
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...recordChatCitationRoute,
      middleware: requireApiKey({
        permissions: writeChatPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { chatId } = c.req.valid("param")

      return c.json(
        await runChatsRouteEffect(
          service.recordCitationEffect(getApiActor(c), {
            chatId,
            values: c.req.valid("json"),
          })
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...startChatStreamRoute,
      middleware: requireApiKey({
        permissions: writeChatPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { chatId } = c.req.valid("param")

      return c.json(
        await runChatsRouteEffect(
          service.startStreamEffect(getApiActor(c), {
            chatId,
            values: c.req.valid("json"),
          })
        ),
        201
      )
    }
  )

  app.openapi(
    {
      ...completeChatStreamRoute,
      middleware: requireApiKey({
        permissions: writeChatPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { chatId, streamId } = c.req.valid("param")

      return c.json(
        await runChatsRouteEffect(
          service.completeStreamEffect(getApiActor(c), {
            chatId,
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
      ...failChatStreamRoute,
      middleware: requireApiKey({
        permissions: writeChatPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { chatId, streamId } = c.req.valid("param")

      return c.json(
        await runChatsRouteEffect(
          service.failStreamEffect(getApiActor(c), {
            chatId,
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
      ...cancelChatStreamRoute,
      middleware: requireApiKey({
        permissions: writeChatPermissions,
        verifyApiKey: options.verifyApiKey,
      }),
    },
    async (c) => {
      const { chatId, streamId } = c.req.valid("param")

      return c.json(
        await runChatsRouteEffect(
          service.cancelStreamEffect(getApiActor(c), {
            chatId,
            streamId,
          })
        ),
        200
      )
    }
  )

  return app
}
