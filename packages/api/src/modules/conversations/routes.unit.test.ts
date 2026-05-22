import { OpenAPIHono } from "@hono/zod-openapi"
import type { ApiActorContext } from "@repo/auth"
import { ChatInvalidStateError, ChatNotFoundError } from "@repo/chat"
import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import { apiKeyHeaderName, type ApiKeyVerifier } from "../../middleware/api-key-auth.js"
import { errorHandler } from "../../middleware/error-handler.js"

import { createConversationRoutes } from "./routes.js"
import type {
  ConversationAttachmentResponse,
  ConversationCitationResponse,
  ConversationListResponse,
  ConversationMessageListResponse,
  ConversationMessageResponse,
  ConversationParticipantResponse,
  ConversationResponse,
  ConversationStreamResponse,
} from "./schemas.js"
import type { ConversationsApiService } from "./service.js"

const validActor = {
  actorType: "api_key",
  apiKeyId: "key_123",
  configId: "org_test",
  environment: "test",
  organizationId: "org_123",
  permissions: {
    organization: ["read", "write"],
  },
} satisfies ApiActorContext

describe("conversation routes", () => {
  it("creates conversations through the service", async () => {
    const service = createConversationsServiceStub()
    const app = createTestConversationApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/", {
      body: JSON.stringify({
        ownerUserId: "user_123",
        title: "Questionnaire intake",
        visibility: "organization",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual(buildConversationResponse())
    expect(response.status).toBe(201)
    expect(service.createConversationEffect).toHaveBeenCalledWith(validActor, {
      ownerUserId: "user_123",
      title: "Questionnaire intake",
      visibility: "organization",
    })
  })

  it("lists and fetches conversations through the service", async () => {
    const service = createConversationsServiceStub()
    const app = createTestConversationApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const listResponse = await app.request("/?limit=10&ownerUserId=user_123&status=active", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })
    const getResponse = await app.request("/conv_123", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })

    await expect(listResponse.json()).resolves.toEqual(buildConversationListResponse())
    expect(listResponse.status).toBe(200)
    expect(service.listConversationsEffect).toHaveBeenCalledWith(validActor, {
      limit: 10,
      ownerUserId: "user_123",
      status: "active",
    })
    await expect(getResponse.json()).resolves.toEqual(buildConversationResponse())
    expect(getResponse.status).toBe(200)
    expect(service.getConversationEffect).toHaveBeenCalledWith(validActor, {
      conversationId: "conv_123",
    })
  })

  it("posts and lists conversation messages through the service", async () => {
    const service = createConversationsServiceStub()
    const app = createTestConversationApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const postResponse = await app.request("/conv_123/messages", {
      body: JSON.stringify({
        parts: [
          {
            text: "Summarize this document.",
            type: "text",
          },
        ],
        role: "user",
        source: "human",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const listResponse = await app.request("/conv_123/messages", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })

    await expect(postResponse.json()).resolves.toEqual(buildMessageResponse())
    expect(postResponse.status).toBe(201)
    expect(service.postMessageEffect).toHaveBeenCalledWith(validActor, {
      conversationId: "conv_123",
      values: {
        parts: [
          {
            text: "Summarize this document.",
            type: "text",
          },
        ],
        role: "user",
        source: "human",
      },
    })
    await expect(listResponse.json()).resolves.toEqual(buildMessageListResponse())
    expect(listResponse.status).toBe(200)
    expect(service.listMessagesEffect).toHaveBeenCalledWith(validActor, {
      conversationId: "conv_123",
    })
  })

  it("rejects empty message parts before calling the service", async () => {
    const service = createConversationsServiceStub()
    const app = createTestConversationApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/conv_123/messages", {
      body: JSON.stringify({
        parts: [],
        role: "user",
        source: "human",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    expect(response.status).toBe(400)
    expect(service.postMessageEffect).not.toHaveBeenCalled()
  })

  it("records citations through the service", async () => {
    const service = createConversationsServiceStub()
    const app = createTestConversationApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/conv_123/citations", {
      body: JSON.stringify({
        conversationMessageId: "convmsg_123",
        documentChunkId: "docchunk_123",
        partIndex: 0,
        resourceId: "docchunk_123",
        resourceType: "document_chunk",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual(buildCitationResponse())
    expect(response.status).toBe(201)
    expect(service.recordCitationEffect).toHaveBeenCalledWith(validActor, {
      conversationId: "conv_123",
      values: {
        conversationMessageId: "convmsg_123",
        documentChunkId: "docchunk_123",
        partIndex: 0,
        resourceId: "docchunk_123",
        resourceType: "document_chunk",
      },
    })
  })

  it("archives conversations and adds participants through the service", async () => {
    const service = createConversationsServiceStub()
    const app = createTestConversationApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const archiveResponse = await app.request("/conv_123/archive", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
      method: "POST",
    })
    const participantResponse = await app.request("/conv_123/participants", {
      body: JSON.stringify({
        participantType: "user",
        userId: "user_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(archiveResponse.json()).resolves.toEqual(buildConversationResponse())
    expect(archiveResponse.status).toBe(200)
    expect(service.archiveConversationEffect).toHaveBeenCalledWith(validActor, {
      conversationId: "conv_123",
    })
    await expect(participantResponse.json()).resolves.toEqual(buildParticipantResponse())
    expect(participantResponse.status).toBe(201)
    expect(service.addParticipantEffect).toHaveBeenCalledWith(validActor, {
      conversationId: "conv_123",
      values: {
        participantType: "user",
        userId: "user_123",
      },
    })
  })

  it("attaches resources and controls conversation streams through the service", async () => {
    const service = createConversationsServiceStub()
    const app = createTestConversationApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const attachmentResponse = await app.request("/conv_123/attachments", {
      body: JSON.stringify({
        conversationMessageId: "convmsg_123",
        resourceId: "doc_123",
        resourceType: "document",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const startResponse = await app.request("/conv_123/streams", {
      body: JSON.stringify({
        aiGenerationId: "aigen_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const completeResponse = await app.request("/conv_123/streams/convstream_123/complete", {
      body: JSON.stringify({
        responseMessageId: "convmsg_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const failResponse = await app.request("/conv_123/streams/convstream_123/fail", {
      body: JSON.stringify({
        errorCode: "provider_error",
        errorMessage: "Provider failed.",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const cancelResponse = await app.request("/conv_123/streams/convstream_123/cancel", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
      method: "POST",
    })

    await expect(attachmentResponse.json()).resolves.toEqual(buildAttachmentResponse())
    expect(attachmentResponse.status).toBe(201)
    expect(service.attachResourceEffect).toHaveBeenCalledWith(validActor, {
      conversationId: "conv_123",
      values: {
        conversationMessageId: "convmsg_123",
        resourceId: "doc_123",
        resourceType: "document",
      },
    })
    await expect(startResponse.json()).resolves.toEqual(buildStreamResponse())
    expect(startResponse.status).toBe(201)
    expect(service.startStreamEffect).toHaveBeenCalledWith(validActor, {
      conversationId: "conv_123",
      values: {
        aiGenerationId: "aigen_123",
      },
    })
    await expect(completeResponse.json()).resolves.toEqual(buildStreamResponse())
    expect(completeResponse.status).toBe(200)
    expect(service.completeStreamEffect).toHaveBeenCalledWith(validActor, {
      conversationId: "conv_123",
      streamId: "convstream_123",
      values: {
        responseMessageId: "convmsg_123",
      },
    })
    await expect(failResponse.json()).resolves.toEqual(buildStreamResponse())
    expect(failResponse.status).toBe(200)
    expect(service.failStreamEffect).toHaveBeenCalledWith(validActor, {
      conversationId: "conv_123",
      streamId: "convstream_123",
      values: {
        errorCode: "provider_error",
        errorMessage: "Provider failed.",
      },
    })
    await expect(cancelResponse.json()).resolves.toEqual(buildStreamResponse())
    expect(cancelResponse.status).toBe(200)
    expect(service.cancelStreamEffect).toHaveBeenCalledWith(validActor, {
      conversationId: "conv_123",
      streamId: "convstream_123",
    })
  })

  it("maps chat service errors to JSON responses", async () => {
    const service = createConversationsServiceStub({
      getConversationEffect: vi.fn<ConversationsApiService["getConversationEffect"]>(() =>
        Effect.fail(
          new ChatNotFoundError({
            resourceId: "conv_missing",
            resourceType: "conversation",
          })
        )
      ),
    })
    const app = createTestConversationApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/conv_missing", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })

    await expect(response.json()).resolves.toEqual({
      code: "CHAT_RESOURCE_NOT_FOUND",
      error: "Chat conversation was not found.",
    })
    expect(response.status).toBe(404)
  })

  it("maps invalid conversation state failures to conflict responses", async () => {
    const service = createConversationsServiceStub({
      postMessageEffect: vi.fn<ConversationsApiService["postMessageEffect"]>(() =>
        Effect.fail(
          new ChatInvalidStateError({
            currentStatus: "archived",
            expectedStatus: "active",
            resourceId: "conv_123",
            resourceType: "conversation",
            transition: "post message to",
          })
        )
      ),
    })
    const app = createTestConversationApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/conv_123/messages", {
      body: JSON.stringify({
        parts: [
          {
            text: "Too late.",
            type: "text",
          },
        ],
        role: "user",
        source: "human",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "CHAT_INVALID_STATE",
      error: "Cannot post message to conversation conv_123 from archived; expected active.",
    })
    expect(response.status).toBe(409)
  })

  it("rejects missing API keys before calling the service", async () => {
    const service = createConversationsServiceStub()
    const verifyApiKey = vi.fn<ApiKeyVerifier>(async () => validActor)
    const app = createTestConversationApp({
      service,
      verifyApiKey,
    })
    const response = await app.request("/", {
      body: JSON.stringify({
        ownerUserId: "user_123",
        title: "Questionnaire intake",
      }),
      headers: {
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "API_KEY_MISSING",
      error: "Missing API key.",
    })
    expect(response.status).toBe(401)
    expect(verifyApiKey).not.toHaveBeenCalled()
    expect(service.createConversationEffect).not.toHaveBeenCalled()
  })
})

function createTestConversationApp(options: Parameters<typeof createConversationRoutes>[0]) {
  const app = new OpenAPIHono()

  app.onError(errorHandler)
  app.route("/", createConversationRoutes(options))

  return app
}

function createConversationsServiceStub(
  overrides: Partial<ConversationsApiService> = {}
): ConversationsApiService {
  return {
    addParticipantEffect:
      overrides.addParticipantEffect ??
      vi.fn<ConversationsApiService["addParticipantEffect"]>(() =>
        Effect.succeed(buildParticipantResponse())
      ),
    archiveConversationEffect:
      overrides.archiveConversationEffect ??
      vi.fn<ConversationsApiService["archiveConversationEffect"]>(() =>
        Effect.succeed(buildConversationResponse())
      ),
    attachResourceEffect:
      overrides.attachResourceEffect ??
      vi.fn<ConversationsApiService["attachResourceEffect"]>(() =>
        Effect.succeed(buildAttachmentResponse())
      ),
    cancelStreamEffect:
      overrides.cancelStreamEffect ??
      vi.fn<ConversationsApiService["cancelStreamEffect"]>(() =>
        Effect.succeed(buildStreamResponse())
      ),
    completeStreamEffect:
      overrides.completeStreamEffect ??
      vi.fn<ConversationsApiService["completeStreamEffect"]>(() =>
        Effect.succeed(buildStreamResponse())
      ),
    createConversationEffect:
      overrides.createConversationEffect ??
      vi.fn<ConversationsApiService["createConversationEffect"]>(() =>
        Effect.succeed(buildConversationResponse())
      ),
    failStreamEffect:
      overrides.failStreamEffect ??
      vi.fn<ConversationsApiService["failStreamEffect"]>(() =>
        Effect.succeed(buildStreamResponse())
      ),
    getConversationEffect:
      overrides.getConversationEffect ??
      vi.fn<ConversationsApiService["getConversationEffect"]>(() =>
        Effect.succeed(buildConversationResponse())
      ),
    listConversationsEffect:
      overrides.listConversationsEffect ??
      vi.fn<ConversationsApiService["listConversationsEffect"]>(() =>
        Effect.succeed(buildConversationListResponse())
      ),
    listMessagesEffect:
      overrides.listMessagesEffect ??
      vi.fn<ConversationsApiService["listMessagesEffect"]>(() =>
        Effect.succeed(buildMessageListResponse())
      ),
    postMessageEffect:
      overrides.postMessageEffect ??
      vi.fn<ConversationsApiService["postMessageEffect"]>(() =>
        Effect.succeed(buildMessageResponse())
      ),
    recordCitationEffect:
      overrides.recordCitationEffect ??
      vi.fn<ConversationsApiService["recordCitationEffect"]>(() =>
        Effect.succeed(buildCitationResponse())
      ),
    startStreamEffect:
      overrides.startStreamEffect ??
      vi.fn<ConversationsApiService["startStreamEffect"]>(() =>
        Effect.succeed(buildStreamResponse())
      ),
  }
}

function buildConversationListResponse(): ConversationListResponse {
  return {
    conversations: [buildConversationResponse()],
    total: 1,
  }
}

function buildConversationResponse(): ConversationResponse {
  return {
    archivedAt: null,
    createdAt: "2026-05-21T00:00:00.000Z",
    createdByActor: {
      id: "key_123",
      type: "api_key",
    },
    forkedFromConversationId: null,
    id: "conv_123",
    organizationId: "org_123",
    origin: "user",
    ownerUserId: "user_123",
    status: "active",
    title: "Questionnaire intake",
    updatedAt: "2026-05-21T00:00:00.000Z",
    visibility: "private",
    workspaceId: "workspace_123",
  }
}

function buildMessageListResponse(): ConversationMessageListResponse {
  return {
    messages: [buildMessageResponse()],
    total: 1,
  }
}

function buildMessageResponse(): ConversationMessageResponse {
  return {
    agentRunId: null,
    aiGenerationId: null,
    conversationId: "conv_123",
    createdAt: "2026-05-21T00:00:00.000Z",
    createdByActor: {
      id: "key_123",
      type: "api_key",
    },
    id: "convmsg_123",
    metadata: null,
    organizationId: "org_123",
    parts: [
      {
        text: "Summarize this document.",
        type: "text",
      },
    ],
    role: "user",
    source: "human",
    workspaceId: "workspace_123",
  }
}

function buildParticipantResponse(): ConversationParticipantResponse {
  return {
    agentProfileId: null,
    conversationId: "conv_123",
    displayName: null,
    id: "convpart_123",
    joinedAt: "2026-05-21T00:00:00.000Z",
    leftAt: null,
    organizationId: "org_123",
    participantType: "user",
    userId: "user_123",
    workspaceId: "workspace_123",
  }
}

function buildAttachmentResponse(): ConversationAttachmentResponse {
  return {
    conversationId: "conv_123",
    conversationMessageId: "convmsg_123",
    createdAt: "2026-05-21T00:00:00.000Z",
    id: "convatt_123",
    label: null,
    metadata: null,
    organizationId: "org_123",
    resourceId: "doc_123",
    resourceType: "document",
    storageObjectId: null,
    workspaceId: "workspace_123",
  }
}

function buildCitationResponse(): ConversationCitationResponse {
  return {
    conversationId: "conv_123",
    conversationMessageId: "convmsg_123",
    createdAt: "2026-05-21T00:00:00.000Z",
    documentChunkId: "docchunk_123",
    documentId: "doc_123",
    documentSourceSpanId: "docspan_123",
    id: "convcite_123",
    metadata: null,
    organizationId: "org_123",
    partIndex: 0,
    quoteHash: "ad7facb2586fc6e966c004d7d1d16b024f5805ff7d140a8f78f1e9ad1901b1a1",
    resourceId: "docchunk_123",
    resourceType: "document_chunk",
    workspaceId: "workspace_123",
  }
}

function buildStreamResponse(): ConversationStreamResponse {
  return {
    agentRunId: null,
    aiGenerationId: "aigen_123",
    canceledAt: null,
    completedAt: null,
    conversationId: "conv_123",
    createdAt: "2026-05-21T00:00:00.000Z",
    errorCode: null,
    errorMessage: null,
    failedAt: null,
    id: "convstream_123",
    organizationId: "org_123",
    responseMessageId: null,
    startedAt: "2026-05-21T00:00:00.000Z",
    status: "streaming",
    updatedAt: "2026-05-21T00:00:00.000Z",
    workspaceId: "workspace_123",
  }
}
