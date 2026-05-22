import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import type { ApiActorContext } from "@repo/auth"
import { createChatService } from "@repo/chat"
import { chatTestDate, createMemoryChatRepository } from "@repo/chat/testing"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createConversationsApiService } from "./service.js"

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

describe("createConversationsApiService", () => {
  it.effect("exposes the minimal conversation transcript path", () =>
    Effect.gen(function* () {
      const repository = createMemoryChatRepository()
      const auditRepository = createMemoryAuditEventRepository()
      const audit = createAuditService({
        createId: createIdSequence(["audit_1", "audit_2", "audit_3"]),
        getRepository: () => auditRepository,
        now: () => chatTestDate,
      })
      const chat = createChatService({
        audit,
        createCitationId: () => "convcite_1",
        createConversationId: () => "conv_1",
        createMessageId: () => "convmsg_1",
        getRepository: () => repository,
        now: () => chatTestDate,
      })
      const service = createConversationsApiService({
        chat,
      })
      const conversation = yield* service.createConversationEffect(validActor, {
        ownerUserId: " user_123 ",
        title: " Questionnaire intake ",
        visibility: "organization",
        workspaceId: "workspace_123",
      })
      const message = yield* service.postMessageEffect(validActor, {
        conversationId: conversation.id,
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
        conversationId: conversation.id,
        values: {
          conversationMessageId: message.id,
          documentChunkId: "docchunk_1",
          documentId: "doc_1",
          documentSourceSpanId: "docspan_1",
          partIndex: 0,
          resourceId: "docchunk_1",
          resourceType: "document_chunk",
        },
      })
      const messages = yield* service.listMessagesEffect(validActor, {
        conversationId: conversation.id,
      })
      const listed = yield* service.listConversationsEffect(validActor, {})
      const fetched = yield* service.getConversationEffect(validActor, {
        conversationId: conversation.id,
      })
      const events = yield* audit.listAuditEventsEffect({
        limit: 10,
        organizationId: conversation.organizationId,
      })

      assert.strictEqual(conversation.id, "conv_1")
      assert.strictEqual(conversation.organizationId, "org_123")
      assert.strictEqual(conversation.ownerUserId, "user_123")
      assert.deepStrictEqual(conversation.createdByActor, {
        id: "key_123",
        type: "api_key",
      })
      assert.strictEqual(message.id, "convmsg_1")
      assert.deepStrictEqual(message.parts, [
        {
          text: "Summarize the uploaded document.",
          type: "text",
        },
      ])
      assert.strictEqual(citation.id, "convcite_1")
      assert.deepStrictEqual(
        messages.messages.map((record) => record.id),
        ["convmsg_1"]
      )
      assert.deepStrictEqual(
        listed.conversations.map((record) => record.id),
        ["conv_1"]
      )
      assert.strictEqual(fetched.id, "conv_1")
      assert.deepStrictEqual(events.map((event) => event.action).sort(), [
        "conversation.citation.recorded",
        "conversation.created",
        "conversation.message.posted",
      ])
    })
  )

  it.effect("requires an organization-scoped API key", () =>
    Effect.gen(function* () {
      const service = createConversationsApiService({
        chat: createChatService({
          getRepository: () => createMemoryChatRepository(),
        }),
      })
      const error = yield* Effect.flip(
        service.createConversationEffect(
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

      assert.strictEqual(error._tag, "ConversationOrganizationRequiredError")
    })
  )
})

function createIdSequence(values: readonly string[]): () => string {
  const remaining = [...values]

  return () => {
    const value = remaining.shift()

    if (!value) {
      throw new Error("No ids remain in test id sequence.")
    }

    return value
  }
}
