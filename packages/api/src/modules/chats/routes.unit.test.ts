import { OpenAPIHono } from "@hono/zod-openapi"
import { createAiGenerationReader } from "@repo/ai"
import { createMemoryAiGenerationRepository } from "@repo/ai/testing"
import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import type { ApiActorContext } from "@repo/auth"
import {
  ChatInvalidStateError,
  ChatNotFoundError,
  createChatExecutionLinkValidator,
  createChatService,
} from "@repo/chat"
import { createOwnerPackageChatLinkedResourceValidator } from "@repo/chat/owner-validation"
import { chatTestDate, createMemoryChatRepository } from "@repo/chat/testing"
import { createEvidenceService } from "@repo/evidence"
import { buildEvidenceClaimRecord, createMemoryEvidenceRepository } from "@repo/evidence/testing"
import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import { apiKeyHeaderName, type ApiKeyVerifier } from "../../middleware/api-key-auth.js"
import { errorHandler } from "../../middleware/error-handler.js"

import { createChatRoutes } from "./routes.js"
import type {
  ChatAttachmentResponse,
  ChatCitationResponse,
  ChatListResponse,
  ChatMessageListResponse,
  ChatMessageResponse,
  ChatParticipantResponse,
  ChatResponse,
  ChatStreamResponse,
} from "./schemas.js"
import { createChatsApiService, type ChatsApiService } from "./service.js"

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

const linkedResourceActor = {
  ...validActor,
  permissions: {
    chat: ["create", "read", "write"],
    chat_message: ["create", "read"],
    chat_message_attachment: ["create"],
    evidence_citation: ["read"],
    evidence_claim: ["read"],
    organization: ["read", "write"],
  },
} satisfies ApiActorContext

describe("chat routes", () => {
  it("creates chats through the service", async () => {
    const service = createChatsServiceStub()
    const app = createTestChatApp({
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

    await expect(response.json()).resolves.toEqual(buildChatResponse())
    expect(response.status).toBe(201)
    expect(service.createChatEffect).toHaveBeenCalledWith(validActor, {
      ownerUserId: "user_123",
      title: "Questionnaire intake",
      visibility: "organization",
    })
  })

  it("lists and fetches chats through the service", async () => {
    const service = createChatsServiceStub()
    const app = createTestChatApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const listResponse = await app.request("/?limit=10&ownerUserId=user_123&status=active", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })
    const getResponse = await app.request("/chat_123", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })

    await expect(listResponse.json()).resolves.toEqual(buildChatListResponse())
    expect(listResponse.status).toBe(200)
    expect(service.listChatsEffect).toHaveBeenCalledWith(validActor, {
      limit: 10,
      ownerUserId: "user_123",
      status: "active",
    })
    await expect(getResponse.json()).resolves.toEqual(buildChatResponse())
    expect(getResponse.status).toBe(200)
    expect(service.getChatEffect).toHaveBeenCalledWith(validActor, {
      chatId: "chat_123",
    })
  })

  it("posts and lists chat messages through the service", async () => {
    const service = createChatsServiceStub()
    const app = createTestChatApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const postResponse = await app.request("/chat_123/messages", {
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
    const listResponse = await app.request("/chat_123/messages", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })

    await expect(postResponse.json()).resolves.toEqual(buildMessageResponse())
    expect(postResponse.status).toBe(201)
    expect(service.postMessageEffect).toHaveBeenCalledWith(validActor, {
      chatId: "chat_123",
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
      chatId: "chat_123",
    })
  })

  it("rejects empty message parts before calling the service", async () => {
    const service = createChatsServiceStub()
    const app = createTestChatApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/chat_123/messages", {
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
    const service = createChatsServiceStub()
    const app = createTestChatApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/chat_123/citations", {
      body: JSON.stringify({
        chatMessageId: "chatmsg_123",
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
      chatId: "chat_123",
      values: {
        chatMessageId: "chatmsg_123",
        documentChunkId: "docchunk_123",
        partIndex: 0,
        resourceId: "docchunk_123",
        resourceType: "document_chunk",
      },
    })
  })

  it("archives chats and adds participants through the service", async () => {
    const service = createChatsServiceStub()
    const app = createTestChatApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const archiveResponse = await app.request("/chat_123/archive", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
      method: "POST",
    })
    const participantResponse = await app.request("/chat_123/participants", {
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

    await expect(archiveResponse.json()).resolves.toEqual(buildChatResponse())
    expect(archiveResponse.status).toBe(200)
    expect(service.archiveChatEffect).toHaveBeenCalledWith(validActor, {
      chatId: "chat_123",
    })
    await expect(participantResponse.json()).resolves.toEqual(buildParticipantResponse())
    expect(participantResponse.status).toBe(201)
    expect(service.addParticipantEffect).toHaveBeenCalledWith(validActor, {
      chatId: "chat_123",
      values: {
        participantType: "user",
        userId: "user_123",
      },
    })
  })

  it("attaches resources and controls chat streams through the service", async () => {
    const service = createChatsServiceStub()
    const app = createTestChatApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const attachmentResponse = await app.request("/chat_123/attachments", {
      body: JSON.stringify({
        chatMessageId: "chatmsg_123",
        resourceId: "doc_123",
        resourceType: "document",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const startResponse = await app.request("/chat_123/streams", {
      body: JSON.stringify({
        aiGenerationId: "aigen_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const completeResponse = await app.request("/chat_123/streams/chatstream_123/complete", {
      body: JSON.stringify({
        responseMessageId: "chatmsg_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const failResponse = await app.request("/chat_123/streams/chatstream_123/fail", {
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
    const cancelResponse = await app.request("/chat_123/streams/chatstream_123/cancel", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
      method: "POST",
    })

    await expect(attachmentResponse.json()).resolves.toEqual(buildAttachmentResponse())
    expect(attachmentResponse.status).toBe(201)
    expect(service.attachResourceEffect).toHaveBeenCalledWith(validActor, {
      chatId: "chat_123",
      values: {
        chatMessageId: "chatmsg_123",
        resourceId: "doc_123",
        resourceType: "document",
      },
    })
    await expect(startResponse.json()).resolves.toEqual(buildStreamResponse())
    expect(startResponse.status).toBe(201)
    expect(service.startStreamEffect).toHaveBeenCalledWith(validActor, {
      chatId: "chat_123",
      values: {
        aiGenerationId: "aigen_123",
      },
    })
    await expect(completeResponse.json()).resolves.toEqual(buildStreamResponse())
    expect(completeResponse.status).toBe(200)
    expect(service.completeStreamEffect).toHaveBeenCalledWith(validActor, {
      chatId: "chat_123",
      streamId: "chatstream_123",
      values: {
        responseMessageId: "chatmsg_123",
      },
    })
    await expect(failResponse.json()).resolves.toEqual(buildStreamResponse())
    expect(failResponse.status).toBe(200)
    expect(service.failStreamEffect).toHaveBeenCalledWith(validActor, {
      chatId: "chat_123",
      streamId: "chatstream_123",
      values: {
        errorCode: "provider_error",
        errorMessage: "Provider failed.",
      },
    })
    await expect(cancelResponse.json()).resolves.toEqual(buildStreamResponse())
    expect(cancelResponse.status).toBe(200)
    expect(service.cancelStreamEffect).toHaveBeenCalledWith(validActor, {
      chatId: "chat_123",
      streamId: "chatstream_123",
    })
  })

  it("rejects a sibling-workspace evidence link through the HTTP boundary", async () => {
    const repository = createMemoryChatRepository()
    const auditRepository = createMemoryAuditEventRepository()
    const evidence = createEvidenceService({
      getRepository: () =>
        createMemoryEvidenceRepository({
          claims: [
            buildEvidenceClaimRecord({
              id: "eclaim_sibling",
              organizationId: "org_123",
              workspaceId: "workspace_456",
            }),
          ],
          workspaceLinks: [
            { id: "workspace_123", organizationId: "org_123" },
            { id: "workspace_456", organizationId: "org_123" },
          ],
        }),
      persistenceMode: "direct",
    })
    const chat = createChatService({
      audit: createAuditService({
        createId: createIdSequence(["audit_1", "audit_2"]),
        getRepository: () => auditRepository,
        now: () => chatTestDate,
      }),
      createAttachmentId: () => "chatatt_unexpected",
      createChatId: () => "chat_123",
      createMessageId: () => "chatmsg_123",
      getRepository: () => repository,
      linkedResources: createOwnerPackageChatLinkedResourceValidator({ evidence }),
      now: () => chatTestDate,
      persistenceMode: "direct",
    })
    const service = createChatsApiService({ chat })
    const createdChat = await Effect.runPromise(
      service.createChatEffect(linkedResourceActor, {
        ownerUserId: "user_123",
        title: "Workspace evidence review",
        workspaceId: "workspace_123",
      })
    )
    const message = await Effect.runPromise(
      service.postMessageEffect(linkedResourceActor, {
        chatId: createdChat.id,
        values: {
          parts: [{ text: "Review this evidence.", type: "text" }],
          role: "user",
          source: "human",
          workspaceId: "workspace_123",
        },
      })
    )
    const app = createTestChatApp({
      service,
      verifyApiKey: async () => linkedResourceActor,
    })

    const response = await app.request(`/${createdChat.id}/attachments`, {
      body: JSON.stringify({
        chatMessageId: message.id,
        resourceId: "eclaim_sibling",
        resourceType: "evidence_claim",
        workspaceId: "workspace_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })

    await expect(response.json()).resolves.toEqual({
      code: "CHAT_LINKED_RESOURCE_NOT_FOUND",
      error: "Linked chat resource evidence_claim was not found.",
    })
    expect(response.status).toBe(404)
    expect(repository.listAttachments()).toEqual([])
  })

  it("rejects a sibling-workspace execution link through the HTTP boundary", async () => {
    const aiRepository = createMemoryAiGenerationRepository()
    await Effect.runPromise(
      aiRepository.createGenerationEffect({
        id: "aigen_sibling",
        mode: "fake",
        model: "fake-model",
        modelProfile: "default",
        operationKind: "generate_text",
        organizationId: "org_123",
        provider: "fake",
        workspaceId: "workspace_456",
      })
    )
    const repository = createMemoryChatRepository()
    const auditRepository = createMemoryAuditEventRepository()
    const audit = createAuditService({
      createId: createIdSequence(["audit_1", "audit_2"]),
      getRepository: () => auditRepository,
      now: () => chatTestDate,
    })
    const chat = createChatService({
      audit,
      createChatId: () => "chat_123",
      createMessageId: () => "chatmsg_unexpected",
      executionLinks: createChatExecutionLinkValidator({
        agentRuns: {
          getAgentRunTargetEffect: () =>
            Effect.succeed({
              organizationId: "org_123",
              workspaceId: "workspace_456",
            }),
        },
        aiGenerations: createAiGenerationReader({ getRepository: () => aiRepository }),
      }),
      getRepository: () => repository,
      now: () => chatTestDate,
      persistenceMode: "direct",
    })
    const service = createChatsApiService({ chat })
    const createdChat = await Effect.runPromise(
      service.createChatEffect(linkedResourceActor, {
        ownerUserId: "user_123",
        title: "Workspace execution review",
        workspaceId: "workspace_123",
      })
    )
    const app = createTestChatApp({
      service,
      verifyApiKey: async () => linkedResourceActor,
    })

    const generationResponse = await app.request(`/${createdChat.id}/messages`, {
      body: JSON.stringify({
        aiGenerationId: "aigen_sibling",
        parts: [{ text: "Not persisted.", type: "text" }],
        role: "assistant",
        source: "ai",
        workspaceId: "workspace_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const runResponse = await app.request(`/${createdChat.id}/messages`, {
      body: JSON.stringify({
        agentRunId: "agrun_sibling",
        parts: [{ text: "Also not persisted.", type: "text" }],
        role: "assistant",
        source: "agent",
        workspaceId: "workspace_123",
      }),
      headers: {
        [apiKeyHeaderName]: "valid-key",
        "content-type": "application/json",
      },
      method: "POST",
    })
    const auditEvents = await Effect.runPromise(
      audit.listAuditEventsEffect({
        limit: 10,
        organizationId: "org_123",
      })
    )

    await expect(generationResponse.json()).resolves.toEqual({
      code: "CHAT_VALIDATION_FAILED",
      error:
        "Chat aiGenerationId must reference a record in the chat organization and exact workspace scope.",
    })
    await expect(runResponse.json()).resolves.toEqual({
      code: "CHAT_VALIDATION_FAILED",
      error:
        "Chat agentRunId must reference a record in the chat organization and exact workspace scope.",
    })
    expect(generationResponse.status).toBe(400)
    expect(runResponse.status).toBe(400)
    expect(repository.listMessages()).toEqual([])
    expect(auditEvents.map((event) => event.action)).toEqual(["chat.created"])
  })

  it("maps chat service errors to JSON responses", async () => {
    const service = createChatsServiceStub({
      getChatEffect: vi.fn<ChatsApiService["getChatEffect"]>(() =>
        Effect.fail(
          new ChatNotFoundError({
            resourceId: "chat_missing",
            resourceType: "chat",
          })
        )
      ),
    })
    const app = createTestChatApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/chat_missing", {
      headers: {
        [apiKeyHeaderName]: "valid-key",
      },
    })

    await expect(response.json()).resolves.toEqual({
      code: "CHAT_RESOURCE_NOT_FOUND",
      error: "Chat chat was not found.",
    })
    expect(response.status).toBe(404)
  })

  it("maps invalid chat state failures to conflict responses", async () => {
    const service = createChatsServiceStub({
      postMessageEffect: vi.fn<ChatsApiService["postMessageEffect"]>(() =>
        Effect.fail(
          new ChatInvalidStateError({
            currentStatus: "archived",
            expectedStatus: "active",
            resourceId: "chat_123",
            resourceType: "chat",
            transition: "post message to",
          })
        )
      ),
    })
    const app = createTestChatApp({
      service,
      verifyApiKey: async () => validActor,
    })
    const response = await app.request("/chat_123/messages", {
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
      error: "Cannot post message to chat chat_123 from archived; expected active.",
    })
    expect(response.status).toBe(409)
  })

  it("rejects missing API keys before calling the service", async () => {
    const service = createChatsServiceStub()
    const verifyApiKey = vi.fn<ApiKeyVerifier>(async () => validActor)
    const app = createTestChatApp({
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
    expect(service.createChatEffect).not.toHaveBeenCalled()
  })
})

function createTestChatApp(options: Parameters<typeof createChatRoutes>[0]) {
  const app = new OpenAPIHono()

  app.onError(errorHandler)
  app.route("/", createChatRoutes(options))

  return app
}

function createChatsServiceStub(overrides: Partial<ChatsApiService> = {}): ChatsApiService {
  return {
    addParticipantEffect:
      overrides.addParticipantEffect ??
      vi.fn<ChatsApiService["addParticipantEffect"]>(() =>
        Effect.succeed(buildParticipantResponse())
      ),
    archiveChatEffect:
      overrides.archiveChatEffect ??
      vi.fn<ChatsApiService["archiveChatEffect"]>(() => Effect.succeed(buildChatResponse())),
    attachResourceEffect:
      overrides.attachResourceEffect ??
      vi.fn<ChatsApiService["attachResourceEffect"]>(() =>
        Effect.succeed(buildAttachmentResponse())
      ),
    cancelStreamEffect:
      overrides.cancelStreamEffect ??
      vi.fn<ChatsApiService["cancelStreamEffect"]>(() => Effect.succeed(buildStreamResponse())),
    completeStreamEffect:
      overrides.completeStreamEffect ??
      vi.fn<ChatsApiService["completeStreamEffect"]>(() => Effect.succeed(buildStreamResponse())),
    createChatEffect:
      overrides.createChatEffect ??
      vi.fn<ChatsApiService["createChatEffect"]>(() => Effect.succeed(buildChatResponse())),
    failStreamEffect:
      overrides.failStreamEffect ??
      vi.fn<ChatsApiService["failStreamEffect"]>(() => Effect.succeed(buildStreamResponse())),
    getChatEffect:
      overrides.getChatEffect ??
      vi.fn<ChatsApiService["getChatEffect"]>(() => Effect.succeed(buildChatResponse())),
    listChatsEffect:
      overrides.listChatsEffect ??
      vi.fn<ChatsApiService["listChatsEffect"]>(() => Effect.succeed(buildChatListResponse())),
    listMessagesEffect:
      overrides.listMessagesEffect ??
      vi.fn<ChatsApiService["listMessagesEffect"]>(() =>
        Effect.succeed(buildMessageListResponse())
      ),
    postMessageEffect:
      overrides.postMessageEffect ??
      vi.fn<ChatsApiService["postMessageEffect"]>(() => Effect.succeed(buildMessageResponse())),
    recordCitationEffect:
      overrides.recordCitationEffect ??
      vi.fn<ChatsApiService["recordCitationEffect"]>(() => Effect.succeed(buildCitationResponse())),
    startStreamEffect:
      overrides.startStreamEffect ??
      vi.fn<ChatsApiService["startStreamEffect"]>(() => Effect.succeed(buildStreamResponse())),
  }
}

function buildChatListResponse(): ChatListResponse {
  return {
    chats: [buildChatResponse()],
    total: 1,
  }
}

function buildChatResponse(): ChatResponse {
  return {
    archivedAt: null,
    createdAt: "2026-05-21T00:00:00.000Z",
    createdByActor: {
      id: "key_123",
      type: "api_key",
    },
    forkedFromChatId: null,
    id: "chat_123",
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

function buildMessageListResponse(): ChatMessageListResponse {
  return {
    messages: [buildMessageResponse()],
    total: 1,
  }
}

function buildMessageResponse(): ChatMessageResponse {
  return {
    agentRunId: null,
    aiGenerationId: null,
    chatId: "chat_123",
    createdAt: "2026-05-21T00:00:00.000Z",
    createdByActor: {
      id: "key_123",
      type: "api_key",
    },
    id: "chatmsg_123",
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

function buildParticipantResponse(): ChatParticipantResponse {
  return {
    agentProfileId: null,
    chatId: "chat_123",
    displayName: null,
    id: "chatpart_123",
    joinedAt: "2026-05-21T00:00:00.000Z",
    leftAt: null,
    organizationId: "org_123",
    participantType: "user",
    userId: "user_123",
    workspaceId: "workspace_123",
  }
}

function buildAttachmentResponse(): ChatAttachmentResponse {
  return {
    chatId: "chat_123",
    chatMessageId: "chatmsg_123",
    createdAt: "2026-05-21T00:00:00.000Z",
    id: "chatatt_123",
    label: null,
    metadata: null,
    organizationId: "org_123",
    resourceId: "doc_123",
    resourceType: "document",
    storageObjectId: null,
    workspaceId: "workspace_123",
  }
}

function buildCitationResponse(): ChatCitationResponse {
  return {
    chatId: "chat_123",
    chatMessageId: "chatmsg_123",
    createdAt: "2026-05-21T00:00:00.000Z",
    documentChunkId: "docchunk_123",
    documentId: "doc_123",
    documentSourceSpanId: "docspan_123",
    id: "chatcite_123",
    metadata: null,
    organizationId: "org_123",
    partIndex: 0,
    quoteHash: "ad7facb2586fc6e966c004d7d1d16b024f5805ff7d140a8f78f1e9ad1901b1a1",
    resourceId: "docchunk_123",
    resourceType: "document_chunk",
    workspaceId: "workspace_123",
  }
}

function buildStreamResponse(): ChatStreamResponse {
  return {
    agentRunId: null,
    aiGenerationId: "aigen_123",
    canceledAt: null,
    completedAt: null,
    chatId: "chat_123",
    createdAt: "2026-05-21T00:00:00.000Z",
    errorCode: null,
    errorMessage: null,
    failedAt: null,
    id: "chatstream_123",
    organizationId: "org_123",
    responseMessageId: null,
    startedAt: "2026-05-21T00:00:00.000Z",
    status: "streaming",
    updatedAt: "2026-05-21T00:00:00.000Z",
    workspaceId: "workspace_123",
  }
}

function createIdSequence(values: readonly string[]): () => string {
  const remaining = [...values]

  return () => {
    const value = remaining.shift()

    if (value === undefined || value.length === 0) {
      throw new Error("No ids remain in test id sequence.")
    }

    return value
  }
}
