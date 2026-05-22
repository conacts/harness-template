import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createMemoryChatRepository, chatTestDate } from "./testing/index.js"

describe("memory chat repository", () => {
  it.effect("creates chats and scopes list results by organization and owner", () =>
    Effect.gen(function* () {
      const repository = createMemoryChatRepository()
      const chat = yield* repository.createChatEffect({
        createdByActor: {
          id: "user_1",
          type: "user",
        },
        id: "chat_1",
        organizationId: "org_1",
        ownerUserId: "user_1",
        title: "Evidence review",
        visibility: "organization",
      })
      yield* repository.createChatEffect({
        createdByActor: {
          id: "user_2",
          type: "user",
        },
        id: "chat_2",
        organizationId: "org_2",
        ownerUserId: "user_2",
        title: "Other review",
      })

      assert.deepStrictEqual(chat, {
        archivedAt: null,
        createdAt: chatTestDate,
        createdByActor: {
          id: "user_1",
          type: "user",
        },
        forkedFromChatId: null,
        id: "chat_1",
        organizationId: "org_1",
        origin: "user",
        ownerUserId: "user_1",
        status: "active",
        title: "Evidence review",
        updatedAt: chatTestDate,
        visibility: "organization",
        workspaceId: null,
      })

      const scoped = yield* repository.listChatsEffect({
        limit: 10,
        organizationId: "org_1",
        ownerUserId: "user_1",
      })
      const archived = yield* repository.archiveChatEffect({
        archivedAt: new Date("2026-01-01T00:00:01.000Z"),
        chatId: chat.id,
        organizationId: chat.organizationId,
      })
      const crossOrganization = yield* repository.getChatEffect({
        chatId: "chat_1",
        organizationId: "org_2",
      })

      assert.deepStrictEqual(
        scoped.map((record) => record.id),
        ["chat_1"]
      )
      assert.strictEqual(archived?.status, "archived")
      assert.deepStrictEqual(archived?.updatedAt, new Date("2026-01-01T00:00:01.000Z"))
      assert.strictEqual(crossOrganization, null)
    })
  )

  it.effect("stores participants, messages, attachments, citations, and transcripts", () =>
    Effect.gen(function* () {
      const repository = createMemoryChatRepository()
      const chat = yield* repository.createChatEffect({
        createdByActor: {
          id: "user_1",
          type: "user",
        },
        id: "chat_1",
        organizationId: "org_1",
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      const participant = yield* repository.addChatParticipantEffect({
        chatId: chat.id,
        id: "chatpart_1",
        organizationId: chat.organizationId,
        participantType: "user",
        userId: chat.ownerUserId,
      })
      const userMessage = yield* repository.postChatMessageEffect({
        chatId: chat.id,
        createdByActor: {
          id: "user_1",
          type: "user",
        },
        id: "chatmsg_1",
        organizationId: chat.organizationId,
        parts: [{ text: "Summarize this evidence.", type: "text" }],
        role: "user",
        source: "human",
      })
      const assistantMessage = yield* repository.postChatMessageEffect({
        aiGenerationId: "ai_gen_1",
        chatId: chat.id,
        createdByActor: {
          id: "agent_1",
          type: "agent",
        },
        id: "chatmsg_2",
        metadata: {
          confidence: 0.9,
        },
        organizationId: chat.organizationId,
        parts: [{ text: "The evidence is supported.", type: "text" }],
        role: "assistant",
        source: "ai",
      })
      yield* repository.attachChatMessageResourceEffect({
        chatId: chat.id,
        chatMessageId: userMessage.id,
        id: "chatatt_1",
        label: "Policy",
        organizationId: chat.organizationId,
        resourceId: "doc_1",
        resourceType: "document",
      })
      yield* repository.recordChatMessageCitationEffect({
        chatId: chat.id,
        chatMessageId: assistantMessage.id,
        id: "chatcite_1",
        organizationId: chat.organizationId,
        partIndex: 0,
        quoteHash: "sha256:quote",
        resourceId: "doc_1",
        resourceType: "document",
      })

      const fetchedUserMessage = yield* repository.getChatMessageEffect({
        chatId: chat.id,
        chatMessageId: userMessage.id,
        organizationId: chat.organizationId,
      })
      const crossOrganizationMessage = yield* repository.getChatMessageEffect({
        chatId: chat.id,
        chatMessageId: userMessage.id,
        organizationId: "org_2",
      })
      const transcript = yield* repository.getChatTranscriptEffect({
        chatId: chat.id,
        organizationId: chat.organizationId,
      })

      assert.strictEqual(fetchedUserMessage?.id, userMessage.id)
      assert.strictEqual(crossOrganizationMessage, null)
      assert.strictEqual(transcript?.chat.id, chat.id)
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
        ["chatatt_1"]
      )
      assert.deepStrictEqual(
        transcript?.citations.map((record) => record.id),
        ["chatcite_1"]
      )
    })
  )

  it.effect("transitions stream state with organization scoping", () =>
    Effect.gen(function* () {
      const repository = createMemoryChatRepository()
      yield* repository.createChatEffect({
        createdByActor: {
          id: "user_1",
          type: "user",
        },
        id: "chat_1",
        organizationId: "org_1",
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      const stream = yield* repository.startChatStreamEffect({
        chatId: "chat_1",
        id: "chatstream_1",
        organizationId: "org_1",
        startedAt: chatTestDate,
      })
      const wrongOrganization = yield* repository.completeChatStreamEffect({
        completedAt: chatTestDate,
        chatId: "chat_1",
        organizationId: "org_2",
        responseMessageId: "chatmsg_1",
        streamId: stream.id,
      })
      const completed = yield* repository.completeChatStreamEffect({
        completedAt: chatTestDate,
        chatId: "chat_1",
        organizationId: "org_1",
        responseMessageId: "chatmsg_1",
        streamId: stream.id,
      })
      const completeAgain = yield* repository.completeChatStreamEffect({
        completedAt: new Date("2026-01-01T00:00:01.000Z"),
        chatId: "chat_1",
        organizationId: "org_1",
        responseMessageId: "chatmsg_1",
        streamId: stream.id,
      })
      const failCompleted = yield* repository.failChatStreamEffect({
        chatId: "chat_1",
        errorMessage: "Too late.",
        failedAt: new Date("2026-01-01T00:00:01.000Z"),
        organizationId: "org_1",
        streamId: stream.id,
      })
      const streamToFail = yield* repository.startChatStreamEffect({
        chatId: "chat_1",
        id: "chatstream_2",
        organizationId: "org_1",
        startedAt: chatTestDate,
      })
      const failed = yield* repository.failChatStreamEffect({
        chatId: "chat_1",
        errorCode: "provider_error",
        errorMessage: "Provider failed.",
        failedAt: new Date("2026-01-01T00:00:01.000Z"),
        organizationId: "org_1",
        streamId: streamToFail.id,
      })
      const streamToCancel = yield* repository.startChatStreamEffect({
        chatId: "chat_1",
        id: "chatstream_3",
        organizationId: "org_1",
        startedAt: chatTestDate,
      })
      const canceled = yield* repository.cancelChatStreamEffect({
        canceledAt: new Date("2026-01-01T00:00:02.000Z"),
        chatId: "chat_1",
        organizationId: "org_1",
        streamId: streamToCancel.id,
      })

      assert.strictEqual(wrongOrganization, null)
      assert.strictEqual(completed?.status, "completed")
      assert.strictEqual(completed?.responseMessageId, "chatmsg_1")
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
