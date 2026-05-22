import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"

import { chatAuditActions } from "./audit/index.js"
import { ChatAuditRecordError, ChatInputError, ChatNotFoundError } from "./errors.js"
import { createChatService, type ChatOrganizationContext } from "./service/index.js"
import { chatTestDate, createMemoryChatRepository } from "./testing/index.js"

describe("createChatService", () => {
  it.effect("returns a health result for the package", () =>
    Effect.gen(function* () {
      const service = createChatService()
      const result = yield* service.checkHealthEffect()

      assert.deepStrictEqual(result, {
        ok: true,
        packageName: "@repo/chat",
      })
    })
  )

  it.effect("creates conversations, posts immutable messages, and records audit events", () =>
    Effect.gen(function* () {
      const { auditRepository, service } = createTestChatService()
      const context = createTestContext()
      const conversation = yield* service.createConversationEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
        visibility: "organization",
      })
      const parts = [{ text: "Summarize this evidence.", type: "text" }]
      const message = yield* service.postConversationMessageEffect(context, {
        conversationId: conversation.id,
        parts,
        role: "user",
        source: "human",
      })

      const firstPart = parts[0]

      assert.ok(firstPart)
      firstPart.text = "Mutated after commit."

      const transcript = yield* service.getConversationTranscriptEffect(context, {
        conversationId: conversation.id,
      })
      const auditEvents = yield* auditRepository.listAuditEventsEffect({
        limit: 10,
        organizationId: context.organizationId,
      })

      assert.strictEqual(message.id, "convmsg_test_1")
      assert.deepStrictEqual(transcript.messages[0]?.parts, [
        { text: "Summarize this evidence.", type: "text" },
      ])
      assert.deepStrictEqual(
        auditEvents.map((event) => event.action).sort(),
        [chatAuditActions.conversationCreated, chatAuditActions.messagePosted].sort()
      )
    })
  )

  it.effect("records the package-local conversation lifecycle audit actions", () =>
    Effect.gen(function* () {
      const { auditRepository, service } = createTestChatService()
      const context = createTestContext()
      const conversation = yield* service.createConversationEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      yield* service.addConversationParticipantEffect(context, {
        conversationId: conversation.id,
        participantType: "user",
        userId: "user_1",
      })
      const assistantMessage = yield* service.postConversationMessageEffect(context, {
        aiGenerationId: "ai_gen_1",
        conversationId: conversation.id,
        parts: [{ text: "The evidence is supported.", type: "text" }],
        role: "assistant",
        source: "ai",
      })
      yield* service.recordConversationMessageCitationEffect(context, {
        conversationId: conversation.id,
        conversationMessageId: assistantMessage.id,
        partIndex: 0,
        resourceId: "doc_1",
        resourceType: "document",
      })
      const completedStream = yield* service.startConversationStreamEffect(context, {
        conversationId: conversation.id,
      })
      yield* service.completeConversationStreamEffect(context, {
        conversationId: conversation.id,
        responseMessageId: assistantMessage.id,
        streamId: completedStream.id,
      })
      const failedStream = yield* service.startConversationStreamEffect(context, {
        conversationId: conversation.id,
      })
      yield* service.failConversationStreamEffect(context, {
        conversationId: conversation.id,
        errorMessage: "Provider failed.",
        streamId: failedStream.id,
      })
      const canceledStream = yield* service.startConversationStreamEffect(context, {
        conversationId: conversation.id,
      })
      yield* service.cancelConversationStreamEffect(context, {
        conversationId: conversation.id,
        streamId: canceledStream.id,
      })
      yield* service.archiveConversationEffect(context, {
        conversationId: conversation.id,
      })

      const auditEvents = yield* auditRepository.listAuditEventsEffect({
        limit: 20,
        organizationId: context.organizationId,
      })
      const uniqueActions = [...new Set(auditEvents.map((event) => event.action))].sort()

      assert.deepStrictEqual(
        uniqueActions,
        [
          chatAuditActions.conversationArchived,
          chatAuditActions.conversationCreated,
          chatAuditActions.messageCitationRecorded,
          chatAuditActions.messagePosted,
          chatAuditActions.participantAdded,
          chatAuditActions.streamCanceled,
          chatAuditActions.streamCompleted,
          chatAuditActions.streamFailed,
          chatAuditActions.streamStarted,
        ].sort()
      )
    })
  )

  it.effect("rejects invalid message parts and AI messages without generation IDs", () =>
    Effect.gen(function* () {
      const { service } = createTestChatService()
      const context = createTestContext()
      const conversation = yield* service.createConversationEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      const partsError = yield* Effect.flip(
        service.postConversationMessageEffect(context, {
          conversationId: conversation.id,
          parts: [],
          role: "user",
          source: "human",
        })
      )
      const aiGenerationError = yield* Effect.flip(
        service.postConversationMessageEffect(context, {
          conversationId: conversation.id,
          parts: [{ text: "Generated answer.", type: "text" }],
          role: "assistant",
          source: "ai",
        })
      )

      assert.ok(partsError instanceof ChatInputError)
      assert.strictEqual(partsError.field, "parts")
      assert.ok(aiGenerationError instanceof ChatInputError)
      assert.strictEqual(aiGenerationError.field, "aiGenerationId")
    })
  )

  it.effect("verifies child writes against the organization-scoped parent conversation", () =>
    Effect.gen(function* () {
      const { service } = createTestChatService()
      const conversation = yield* service.createConversationEffect(createTestContext(), {
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      const message = yield* service.postConversationMessageEffect(createTestContext(), {
        conversationId: conversation.id,
        parts: [{ text: "Tenant-scoped write.", type: "text" }],
        role: "user",
        source: "human",
      })
      const messageError = yield* Effect.flip(
        service.postConversationMessageEffect(createTestContext({ organizationId: "org_2" }), {
          conversationId: conversation.id,
          parts: [{ text: "Cross-tenant write.", type: "text" }],
          role: "user",
          source: "human",
        })
      )
      const attachmentError = yield* Effect.flip(
        service.attachConversationMessageResourceEffect(
          createTestContext({ organizationId: "org_2" }),
          {
            conversationId: conversation.id,
            conversationMessageId: message.id,
            resourceId: "doc_1",
            resourceType: "document",
          }
        )
      )

      assert.ok(messageError instanceof ChatNotFoundError)
      assert.strictEqual(messageError.resourceType, "conversation")
      assert.ok(attachmentError instanceof ChatNotFoundError)
      assert.strictEqual(attachmentError.resourceType, "conversation")
    })
  )

  it.effect("fails loudly when audit recording fails", () =>
    Effect.gen(function* () {
      const repository = createMemoryChatRepository()
      const service = createChatService({
        audit: createAuditService({
          getRepository: () => Promise.reject(new Error("audit unavailable")),
        }),
        createConversationId: () => "conv_test_1",
        getRepository: () => repository,
        now: () => chatTestDate,
      })
      const error = yield* Effect.flip(
        service.createConversationEffect(createTestContext(), {
          ownerUserId: "user_1",
          title: "Evidence review",
        })
      )

      assert.ok(error instanceof ChatAuditRecordError)
    })
  )
})

function createTestChatService() {
  const repository = createMemoryChatRepository()
  const auditRepository = createMemoryAuditEventRepository({
    now: () => chatTestDate,
  })
  const audit = createAuditService({
    createId: createSequenceId("audit_chat_test"),
    getRepository: () => auditRepository,
    now: () => chatTestDate,
  })
  const service = createChatService({
    audit,
    createAttachmentId: createSequenceId("convatt_test"),
    createCitationId: createSequenceId("convcite_test"),
    createConversationId: createSequenceId("conv_test"),
    createMessageId: createSequenceId("convmsg_test"),
    createParticipantId: createSequenceId("convpart_test"),
    createStreamId: createSequenceId("convstream_test"),
    getRepository: () => repository,
    now: () => chatTestDate,
  })

  return {
    auditRepository,
    repository,
    service,
  }
}

function createTestContext(
  overrides: Partial<ChatOrganizationContext> = {}
): ChatOrganizationContext {
  return {
    actor: {
      id: "user_1",
      type: "user",
    },
    organizationId: "org_1",
    ...overrides,
  }
}

function createSequenceId(prefix: string): () => string {
  let index = 0

  return () => {
    index += 1

    return `${prefix}_${index}`
  }
}
