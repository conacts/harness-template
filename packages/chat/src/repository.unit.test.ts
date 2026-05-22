import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createMemoryChatRepository, chatTestDate } from "./testing/index.js"

describe("memory chat repository", () => {
  it.effect("creates conversations and scopes list results by organization and owner", () =>
    Effect.gen(function* () {
      const repository = createMemoryChatRepository()
      const conversation = yield* repository.createConversationEffect({
        createdByActor: {
          id: "user_1",
          type: "user",
        },
        id: "conv_1",
        organizationId: "org_1",
        ownerUserId: "user_1",
        title: "Evidence review",
        visibility: "organization",
      })
      yield* repository.createConversationEffect({
        createdByActor: {
          id: "user_2",
          type: "user",
        },
        id: "conv_2",
        organizationId: "org_2",
        ownerUserId: "user_2",
        title: "Other review",
      })

      assert.deepStrictEqual(conversation, {
        archivedAt: null,
        createdAt: chatTestDate,
        createdByActor: {
          id: "user_1",
          type: "user",
        },
        forkedFromConversationId: null,
        id: "conv_1",
        organizationId: "org_1",
        origin: "user",
        ownerUserId: "user_1",
        status: "active",
        title: "Evidence review",
        updatedAt: chatTestDate,
        visibility: "organization",
        workspaceId: null,
      })

      const scoped = yield* repository.listConversationsEffect({
        limit: 10,
        organizationId: "org_1",
        ownerUserId: "user_1",
      })
      const archived = yield* repository.archiveConversationEffect({
        archivedAt: new Date("2026-01-01T00:00:01.000Z"),
        conversationId: conversation.id,
        organizationId: conversation.organizationId,
      })
      const crossOrganization = yield* repository.getConversationEffect({
        conversationId: "conv_1",
        organizationId: "org_2",
      })

      assert.deepStrictEqual(
        scoped.map((record) => record.id),
        ["conv_1"]
      )
      assert.strictEqual(archived?.status, "archived")
      assert.deepStrictEqual(archived?.updatedAt, new Date("2026-01-01T00:00:01.000Z"))
      assert.strictEqual(crossOrganization, null)
    })
  )

  it.effect("stores participants, messages, attachments, citations, and transcripts", () =>
    Effect.gen(function* () {
      const repository = createMemoryChatRepository()
      const conversation = yield* repository.createConversationEffect({
        createdByActor: {
          id: "user_1",
          type: "user",
        },
        id: "conv_1",
        organizationId: "org_1",
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      const participant = yield* repository.addConversationParticipantEffect({
        conversationId: conversation.id,
        id: "convpart_1",
        organizationId: conversation.organizationId,
        participantType: "user",
        userId: conversation.ownerUserId,
      })
      const userMessage = yield* repository.postConversationMessageEffect({
        conversationId: conversation.id,
        createdByActor: {
          id: "user_1",
          type: "user",
        },
        id: "convmsg_1",
        organizationId: conversation.organizationId,
        parts: [{ text: "Summarize this evidence.", type: "text" }],
        role: "user",
        source: "human",
      })
      const assistantMessage = yield* repository.postConversationMessageEffect({
        aiGenerationId: "ai_gen_1",
        conversationId: conversation.id,
        createdByActor: {
          id: "agent_1",
          type: "agent",
        },
        id: "convmsg_2",
        metadata: {
          confidence: 0.9,
        },
        organizationId: conversation.organizationId,
        parts: [{ text: "The evidence is supported.", type: "text" }],
        role: "assistant",
        source: "ai",
      })
      yield* repository.attachConversationMessageResourceEffect({
        conversationId: conversation.id,
        conversationMessageId: userMessage.id,
        id: "convatt_1",
        label: "Policy",
        organizationId: conversation.organizationId,
        resourceId: "doc_1",
        resourceType: "document",
      })
      yield* repository.recordConversationMessageCitationEffect({
        conversationId: conversation.id,
        conversationMessageId: assistantMessage.id,
        id: "convcite_1",
        organizationId: conversation.organizationId,
        partIndex: 0,
        quoteHash: "sha256:quote",
        resourceId: "doc_1",
        resourceType: "document",
      })

      const fetchedUserMessage = yield* repository.getConversationMessageEffect({
        conversationId: conversation.id,
        conversationMessageId: userMessage.id,
        organizationId: conversation.organizationId,
      })
      const crossOrganizationMessage = yield* repository.getConversationMessageEffect({
        conversationId: conversation.id,
        conversationMessageId: userMessage.id,
        organizationId: "org_2",
      })
      const transcript = yield* repository.getConversationTranscriptEffect({
        conversationId: conversation.id,
        organizationId: conversation.organizationId,
      })

      assert.strictEqual(fetchedUserMessage?.id, userMessage.id)
      assert.strictEqual(crossOrganizationMessage, null)
      assert.strictEqual(transcript?.conversation.id, conversation.id)
      assert.deepStrictEqual(
        transcript?.participants.map((record) => record.id),
        [participant.id]
      )
      assert.deepStrictEqual(
        transcript?.messages.map((record) => record.id),
        [userMessage.id, assistantMessage.id]
      )
      assert.deepStrictEqual(
        transcript?.attachments.map((record) => record.id),
        ["convatt_1"]
      )
      assert.deepStrictEqual(
        transcript?.citations.map((record) => record.id),
        ["convcite_1"]
      )
    })
  )

  it.effect("transitions stream state with organization scoping", () =>
    Effect.gen(function* () {
      const repository = createMemoryChatRepository()
      yield* repository.createConversationEffect({
        createdByActor: {
          id: "user_1",
          type: "user",
        },
        id: "conv_1",
        organizationId: "org_1",
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      const stream = yield* repository.startConversationStreamEffect({
        conversationId: "conv_1",
        id: "convstream_1",
        organizationId: "org_1",
        startedAt: chatTestDate,
      })
      const wrongOrganization = yield* repository.completeConversationStreamEffect({
        completedAt: chatTestDate,
        conversationId: "conv_1",
        organizationId: "org_2",
        responseMessageId: "convmsg_1",
        streamId: stream.id,
      })
      const completed = yield* repository.completeConversationStreamEffect({
        completedAt: chatTestDate,
        conversationId: "conv_1",
        organizationId: "org_1",
        responseMessageId: "convmsg_1",
        streamId: stream.id,
      })
      const completeAgain = yield* repository.completeConversationStreamEffect({
        completedAt: new Date("2026-01-01T00:00:01.000Z"),
        conversationId: "conv_1",
        organizationId: "org_1",
        responseMessageId: "convmsg_1",
        streamId: stream.id,
      })
      const failCompleted = yield* repository.failConversationStreamEffect({
        conversationId: "conv_1",
        errorMessage: "Too late.",
        failedAt: new Date("2026-01-01T00:00:01.000Z"),
        organizationId: "org_1",
        streamId: stream.id,
      })
      const streamToFail = yield* repository.startConversationStreamEffect({
        conversationId: "conv_1",
        id: "convstream_2",
        organizationId: "org_1",
        startedAt: chatTestDate,
      })
      const failed = yield* repository.failConversationStreamEffect({
        conversationId: "conv_1",
        errorCode: "provider_error",
        errorMessage: "Provider failed.",
        failedAt: new Date("2026-01-01T00:00:01.000Z"),
        organizationId: "org_1",
        streamId: streamToFail.id,
      })
      const streamToCancel = yield* repository.startConversationStreamEffect({
        conversationId: "conv_1",
        id: "convstream_3",
        organizationId: "org_1",
        startedAt: chatTestDate,
      })
      const canceled = yield* repository.cancelConversationStreamEffect({
        canceledAt: new Date("2026-01-01T00:00:02.000Z"),
        conversationId: "conv_1",
        organizationId: "org_1",
        streamId: streamToCancel.id,
      })

      assert.strictEqual(wrongOrganization, null)
      assert.strictEqual(completed?.status, "completed")
      assert.strictEqual(completed?.responseMessageId, "convmsg_1")
      assert.deepStrictEqual(completed?.updatedAt, chatTestDate)
      assert.strictEqual(completeAgain, null)
      assert.strictEqual(failCompleted, null)
      assert.strictEqual(failed?.status, "failed")
      assert.strictEqual(failed?.responseMessageId, null)
      assert.strictEqual(failed?.errorCode, "provider_error")
      assert.strictEqual(canceled?.status, "canceled")
    })
  )
})
