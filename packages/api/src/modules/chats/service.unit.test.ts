import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import type { ApiActorContext } from "@repo/auth"
import { createChatService, type ChatLinkedResourceValidator } from "@repo/chat"
import { chatTestDate, createMemoryChatRepository } from "@repo/chat/testing"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createChatsApiService } from "./service.js"

const validActor = {
  actorType: "api_key",
  apiKeyId: "key_123",
  configId: "org_test",
  environment: "test",
  organizationId: "org_123",
  permissions: {
    chat: ["create", "read"],
    chat_message: ["create", "read"],
    chat_message_citation: ["create"],
    organization: ["read", "write"],
  },
} satisfies ApiActorContext

const organizationOnlyActor = {
  ...validActor,
  permissions: {
    organization: ["read", "write"],
  },
} satisfies ApiActorContext

describe("createChatsApiService", () => {
  it.effect("exposes the minimal chat transcript path", () =>
    Effect.gen(function* () {
      const repository = createMemoryChatRepository()
      const auditRepository = createMemoryAuditEventRepository()
      const audit = createAuditService({
        createId: createIdSequence(["audit_1", "audit_2", "audit_3"]),
        getRepository: () => auditRepository,
        now: () => chatTestDate,
      })
      const chatService = createChatService({
        audit,
        createCitationId: () => "chatcite_1",
        createChatId: () => "chat_1",
        createMessageId: () => "chatmsg_1",
        getRepository: () => repository,
        linkedResources: createAllowAllLinkedResourceValidator(),
        now: () => chatTestDate,
        persistenceMode: "direct",
      })
      const service = createChatsApiService({
        chat: chatService,
      })
      const createdChat = yield* service.createChatEffect(validActor, {
        ownerUserId: " user_123 ",
        title: " Questionnaire intake ",
        workspaceId: "workspace_123",
      })
      const message = yield* service.postMessageEffect(validActor, {
        chatId: createdChat.id,
        values: {
          parts: [
            {
              text: "Summarize the uploaded document.",
              type: "text",
            },
          ],
          role: "user",
          source: "human",
        },
      })
      const citation = yield* service.recordCitationEffect(validActor, {
        chatId: createdChat.id,
        values: {
          chatMessageId: message.id,
          documentChunkId: "docchunk_1",
          documentId: "doc_1",
          documentSourceSpanId: "docspan_1",
          partIndex: 0,
          resourceId: "docchunk_1",
          resourceType: "document_chunk",
        },
      })
      const messages = yield* service.listMessagesEffect(validActor, {
        chatId: createdChat.id,
      })
      const listed = yield* service.listChatsEffect(validActor, {})
      const fetched = yield* service.getChatEffect(validActor, {
        chatId: createdChat.id,
      })
      const events = yield* audit.listAuditEventsEffect({
        limit: 10,
        organizationId: createdChat.organizationId,
      })

      assert.strictEqual(createdChat.id, "chat_1")
      assert.strictEqual(createdChat.organizationId, "org_123")
      assert.strictEqual(createdChat.ownerUserId, "user_123")
      assert.strictEqual(createdChat.visibility, "organization")
      assert.deepStrictEqual(createdChat.createdByActor, {
        id: "key_123",
        type: "api_key",
      })
      assert.strictEqual(message.id, "chatmsg_1")
      assert.deepStrictEqual(message.parts, [
        {
          text: "Summarize the uploaded document.",
          type: "text",
        },
      ])
      assert.strictEqual(citation.id, "chatcite_1")
      assert.deepStrictEqual(
        messages.messages.map((record) => record.id),
        ["chatmsg_1"]
      )
      assert.deepStrictEqual(
        listed.chats.map((record) => record.id),
        ["chat_1"]
      )
      assert.strictEqual(fetched.id, "chat_1")
      assert.deepStrictEqual(events.map((event) => event.action).sort(), [
        "chat.citation.recorded",
        "chat.created",
        "chat.message.posted",
      ])
    })
  )

  it.effect("requires an organization-scoped API key", () =>
    Effect.gen(function* () {
      const repository = createMemoryChatRepository()
      const service = createChatsApiService({
        chat: createChatService({
          getRepository: () => repository,
          persistenceMode: "direct",
        }),
      })
      const error = yield* Effect.flip(
        service.createChatEffect(
          {
            ...validActor,
            organizationId: null,
          },
          {
            ownerUserId: "user_123",
            title: "Questionnaire intake",
          }
        )
      )

      assert.strictEqual(error._tag, "ChatOrganizationRequiredError")
    })
  )

  it.effect("denies organization-only API keys before creating chat state", () =>
    Effect.gen(function* () {
      const repository = createMemoryChatRepository()
      const service = createChatsApiService({
        chat: createChatService({
          getRepository: () => repository,
          persistenceMode: "direct",
        }),
      })
      const error = yield* Effect.flip(
        service.createChatEffect(organizationOnlyActor, {
          ownerUserId: "user_123",
          title: "Questionnaire intake",
        })
      )

      assert.strictEqual(error._tag, "AccessDeniedError")
      assert.deepStrictEqual(repository.listChats(), [])
    })
  )
})

function createAllowAllLinkedResourceValidator(): ChatLinkedResourceValidator {
  return {
    validateAttachmentEffect: () => Effect.void,
    validateCitationEffect: () => Effect.void,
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
