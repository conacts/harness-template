import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"

import { chatAuditActions } from "./audit/index.js"
import {
  ChatAuditRecordError,
  ChatInputError,
  ChatInvalidStateError,
  ChatNotFoundError,
  type ChatServiceError,
} from "./errors.js"
import type { ChatAccessAuthorizationInput } from "./access.js"
import type { ChatActor } from "./chat.js"
import {
  createChatService,
  type ChatExecutionLinkValidator,
  type ChatLinkedResourceValidator,
  type ChatOrganizationContext,
} from "./service/index.js"
import { chatTestDate, createMemoryChatRepository } from "./testing/index.js"

describe("chat service lifecycle package tests", () => {
  it.effect("rejects execution links before message, stream, or audit writes", () =>
    Effect.gen(function* () {
      const { auditRepository, repository, service } = createTestChatService({
        validateEffect: (input) =>
          Effect.fail(
            new ChatInputError({
              field:
                input.aiGenerationId !== null && input.aiGenerationId.length > 0
                  ? "aiGenerationId"
                  : "agentRunId",
              message: "Execution link is outside the chat scope.",
            })
          ),
      })
      const context = createTestContext()
      const chat = yield* service.createChatEffect(context, {
        ownerUserId: "user_1",
        title: "Execution link validation",
      })
      const messageError = yield* Effect.flip(
        service.postChatMessageEffect(context, {
          aiGenerationId: "aigen_foreign",
          chatId: chat.id,
          parts: [{ text: "Not persisted.", type: "text" }],
          role: "assistant",
          source: "ai",
        })
      )
      const streamError = yield* Effect.flip(
        service.startChatStreamEffect(context, {
          agentRunId: "agrun_sibling_workspace",
          chatId: chat.id,
        })
      )
      const auditEvents = yield* auditRepository.listAuditEventsEffect({
        limit: 10,
        organizationId: context.organizationId,
      })

      assert.ok(messageError instanceof ChatInputError)
      assert.strictEqual(messageError.field, "aiGenerationId")
      assert.ok(streamError instanceof ChatInputError)
      assert.strictEqual(streamError.field, "agentRunId")
      assert.deepStrictEqual(repository.listMessages(), [])
      assert.deepStrictEqual(repository.listStreams(), [])
      assert.deepStrictEqual(
        auditEvents.map((event) => event.action),
        [chatAuditActions.chatCreated]
      )
    })
  )

  it.effect("creates, lists, fetches, and archives chats", () =>
    Effect.gen(function* () {
      const { auditRepository, service } = createTestChatService()
      const context = createTestContext()

      const chat = yield* service.createChatEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
        visibility: "organization",
      })
      const activeChats = yield* service.listChatsEffect(context, {
        status: "active",
      })
      const fetched = yield* service.getChatEffect(context, {
        chatId: chat.id,
      })
      const archived = yield* service.archiveChatEffect(context, {
        chatId: chat.id,
      })
      const auditEvents = yield* auditRepository.listAuditEventsEffect({
        limit: 10,
        organizationId: context.organizationId,
      })

      assert.strictEqual(chat.id, "chat_test_1")
      assert.strictEqual(chat.status, "active")
      assert.strictEqual(chat.visibility, "organization")
      assert.deepStrictEqual(
        activeChats.map((record) => record.id),
        [chat.id]
      )
      assert.strictEqual(fetched.id, chat.id)
      assert.strictEqual(archived.status, "archived")
      assert.deepStrictEqual(
        auditEvents.map((event) => event.action).sort(),
        [chatAuditActions.chatArchived, chatAuditActions.chatCreated].sort()
      )
    })
  )

  it.effect("enforces private chat ownership across reads, lists, and mutations", () =>
    Effect.gen(function* () {
      const { service } = createTestChatService()
      const ownerContext = createTestContext()
      const otherUserContext = createTestContext({
        actor: {
          id: "user_2",
          type: "user",
        },
      })
      const apiKeyContext = createTestContext({
        actor: {
          id: "key_1",
          type: "api_key",
        },
      })
      const privateChat = yield* service.createChatEffect(ownerContext, {
        ownerUserId: "user_1",
        title: "Private evidence review",
      })
      const organizationChat = yield* service.createChatEffect(ownerContext, {
        ownerUserId: "user_1",
        title: "Organization evidence review",
        visibility: "organization",
      })
      const otherPrivateChat = yield* service.createChatEffect(otherUserContext, {
        ownerUserId: "user_2",
        title: "Other private evidence review",
      })
      const ownerChats = yield* service.listChatsEffect(ownerContext)
      const otherUserChats = yield* service.listChatsEffect(otherUserContext)
      const apiKeyChats = yield* service.listChatsEffect(apiKeyContext)
      const wrongOwnerCreateError = yield* Effect.flip(
        service.createChatEffect(ownerContext, {
          ownerUserId: "user_2",
          title: "Invalid delegated private chat",
        })
      )
      const privateReadError = yield* Effect.flip(
        service.getChatEffect(otherUserContext, {
          chatId: privateChat.id,
        })
      )
      const privateWriteError = yield* Effect.flip(
        service.postChatMessageEffect(otherUserContext, {
          chatId: privateChat.id,
          parts: [{ text: "Cross-user private write.", type: "text" }],
          role: "user",
          source: "human",
        })
      )
      const privateApiKeyReadError = yield* Effect.flip(
        service.getChatEffect(apiKeyContext, {
          chatId: privateChat.id,
        })
      )

      assert.deepStrictEqual(
        ownerChats.map((record) => record.id).sort(),
        [organizationChat.id, privateChat.id].sort()
      )
      assert.deepStrictEqual(
        otherUserChats.map((record) => record.id).sort(),
        [organizationChat.id, otherPrivateChat.id].sort()
      )
      assert.deepStrictEqual(
        apiKeyChats.map((record) => record.id),
        [organizationChat.id]
      )
      assert.ok(wrongOwnerCreateError instanceof ChatInputError)
      assert.strictEqual(wrongOwnerCreateError.field, "ownerUserId")
      assert.ok(privateReadError instanceof ChatNotFoundError)
      assert.ok(privateWriteError instanceof ChatNotFoundError)
      assert.ok(privateApiKeyReadError instanceof ChatNotFoundError)
    })
  )

  it.effect("adds participants to the organization-scoped transcript", () =>
    Effect.gen(function* () {
      const { service } = createTestChatService()
      const context = createTestContext()
      const chat = yield* service.createChatEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
      })

      const participant = yield* service.addChatParticipantEffect(context, {
        chatId: chat.id,
        displayName: "Primary reviewer",
        participantType: "user",
        userId: "user_1",
      })
      const transcript = yield* service.getChatTranscriptEffect(context, {
        chatId: chat.id,
      })

      assert.strictEqual(participant.id, "chatpart_test_1")
      assert.strictEqual(participant.displayName, "Primary reviewer")
      assert.deepStrictEqual(
        transcript.participants.map((record) => record.id),
        [participant.id]
      )
    })
  )

  it.effect("appends immutable messages and lists transcript messages in order", () =>
    Effect.gen(function* () {
      const { service } = createTestChatService()
      const context = createTestContext()
      const chat = yield* service.createChatEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      const parts = [{ text: "Summarize this evidence.", type: "text" }]

      const userMessage = yield* service.postChatMessageEffect(context, {
        chatId: chat.id,
        parts,
        role: "user",
        source: "human",
      })
      const firstPart = parts[0]

      assert.ok(firstPart)
      firstPart.text = "Mutated after append."

      const assistantMessage = yield* service.postChatMessageEffect(context, {
        aiGenerationId: "ai_gen_1",
        chatId: chat.id,
        parts: [{ text: "The evidence is supported.", type: "text" }],
        role: "assistant",
        source: "ai",
      })
      const transcript = yield* service.getChatTranscriptEffect(context, {
        chatId: chat.id,
      })

      assert.deepStrictEqual(
        transcript.messages.map((record) => record.id),
        [userMessage.id, assistantMessage.id]
      )
      assert.deepStrictEqual(transcript.messages[0]?.parts, [
        { text: "Summarize this evidence.", type: "text" },
      ])
    })
  )

  it.effect("keeps child workspace scope tied to the parent chat", () =>
    Effect.gen(function* () {
      const { service } = createTestChatService()
      const workspaceContext = createTestContext({
        workspaceId: "workspace_context",
      })
      const organizationChat = yield* service.createChatEffect(createTestContext(), {
        ownerUserId: "user_1",
        title: "Organization-level review",
        workspaceId: null,
      })
      const scopedOrgCreateError = yield* Effect.flip(
        service.createChatEffect(workspaceContext, {
          ownerUserId: "user_1",
          title: "Invalid organization-level review",
          workspaceId: null,
        })
      )
      const organizationMessage = yield* service.postChatMessageEffect(createTestContext(), {
        chatId: organizationChat.id,
        parts: [{ text: "Keep this organization-scoped.", type: "text" }],
        role: "user",
        source: "human",
      })
      const scopedOrgReadError = yield* Effect.flip(
        service.getChatEffect(workspaceContext, {
          chatId: organizationChat.id,
        })
      )
      const workspaceChat = yield* service.createChatEffect(workspaceContext, {
        ownerUserId: "user_1",
        title: "Workspace review",
      })
      const workspaceMessage = yield* service.postChatMessageEffect(workspaceContext, {
        chatId: workspaceChat.id,
        parts: [{ text: "Keep this workspace-scoped.", type: "text" }],
        role: "user",
        source: "human",
      })
      const forkedWorkspaceChat = yield* service.createChatEffect(workspaceContext, {
        forkedFromChatId: workspaceChat.id,
        ownerUserId: "user_1",
        title: "Forked workspace review",
      })
      yield* service.createChatEffect(createTestContext(), {
        ownerUserId: "user_1",
        title: "Other workspace review",
        workspaceId: "other_workspace",
      })
      const scopedChats = yield* service.listChatsEffect(workspaceContext)
      const mismatchError = yield* Effect.flip(
        service.postChatMessageEffect(workspaceContext, {
          chatId: workspaceChat.id,
          parts: [{ text: "Wrong workspace.", type: "text" }],
          role: "user",
          source: "human",
          workspaceId: "other_workspace",
        })
      )
      const forkOrgError = yield* Effect.flip(
        service.createChatEffect(workspaceContext, {
          forkedFromChatId: organizationChat.id,
          ownerUserId: "user_1",
          title: "Invalid fork",
        })
      )
      const forkMismatchError = yield* Effect.flip(
        service.createChatEffect(createTestContext(), {
          forkedFromChatId: workspaceChat.id,
          ownerUserId: "user_1",
          title: "Invalid workspace fork",
          workspaceId: "other_workspace",
        })
      )

      assert.strictEqual(organizationChat.workspaceId, null)
      assert.strictEqual(organizationMessage.workspaceId, null)
      assert.ok(scopedOrgCreateError instanceof ChatInputError)
      assert.ok(scopedOrgReadError instanceof ChatNotFoundError)
      assert.strictEqual(workspaceChat.workspaceId, "workspace_context")
      assert.strictEqual(workspaceMessage.workspaceId, "workspace_context")
      assert.strictEqual(forkedWorkspaceChat.workspaceId, "workspace_context")
      assert.strictEqual(forkedWorkspaceChat.forkedFromChatId, workspaceChat.id)
      assert.deepStrictEqual(
        scopedChats.map((record) => record.id).sort(),
        [workspaceChat.id, forkedWorkspaceChat.id].sort()
      )
      assert.ok(mismatchError instanceof ChatInputError)
      assert.strictEqual(mismatchError.field, "workspaceId")
      assert.ok(forkOrgError instanceof ChatNotFoundError)
      assert.ok(forkMismatchError instanceof ChatInputError)
      assert.strictEqual(forkMismatchError.field, "workspaceId")
    })
  )

  it.effect("derives workspace scope from the authorization actor", () =>
    Effect.gen(function* () {
      const { service } = createTestChatService()
      const scopedAuthorization = {
        actor: {
          organizationId: "org_1",
          type: "user",
          userId: "user_1",
          workspaceId: "workspace_context",
        },
        permissionGrants: createTestPermissionGrants(),
      } satisfies ChatAccessAuthorizationInput
      const scopedContext = createTestContext({
        authorization: scopedAuthorization,
      })

      const organizationChat = yield* service.createChatEffect(createTestContext(), {
        ownerUserId: "user_1",
        title: "Organization-level review",
        visibility: "organization",
      })
      const workspaceChat = yield* service.createChatEffect(scopedContext, {
        ownerUserId: "user_1",
        title: "Scoped workspace review",
        visibility: "organization",
      })
      const scopedChats = yield* service.listChatsEffect(scopedContext)
      const mismatchError = yield* Effect.flip(
        service.listChatsEffect(
          createTestContext({
            authorization: scopedAuthorization,
            workspaceId: "other_workspace",
          })
        )
      )

      assert.strictEqual(organizationChat.workspaceId, null)
      assert.strictEqual(workspaceChat.workspaceId, "workspace_context")
      assert.deepStrictEqual(
        scopedChats.map((record) => record.id),
        [workspaceChat.id]
      )
      assert.ok(mismatchError instanceof ChatInputError)
      assert.strictEqual(mismatchError.field, "workspaceId")
    })
  )

  it.effect("rejects invalid participants, message sources, and stream responses", () =>
    Effect.gen(function* () {
      const { service } = createTestChatService()
      const context = createTestContext()
      const chat = yield* service.createChatEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      const userParticipantError = yield* Effect.flip(
        service.addChatParticipantEffect(context, {
          chatId: chat.id,
          participantType: "user",
        })
      )
      const agentParticipantError = yield* Effect.flip(
        service.addChatParticipantEffect(context, {
          chatId: chat.id,
          participantType: "agent",
          userId: "user_1",
        })
      )
      const systemParticipantError = yield* Effect.flip(
        service.addChatParticipantEffect(context, {
          chatId: chat.id,
          participantType: "system",
          userId: "user_1",
        })
      )
      const userMessage = yield* service.postChatMessageEffect(context, {
        chatId: chat.id,
        parts: [{ text: "Human request.", type: "text" }],
        role: "user",
        source: "human",
      })
      const stream = yield* service.startChatStreamEffect(context, {
        chatId: chat.id,
      })
      const invalidMessageError = yield* Effect.flip(
        service.postChatMessageEffect(context, {
          chatId: chat.id,
          parts: [{ text: "Wrong source.", type: "text" }],
          role: "assistant",
          source: "human",
        })
      )
      const missingAgentRunError = yield* Effect.flip(
        service.postChatMessageEffect(context, {
          chatId: chat.id,
          parts: [{ text: "Agent response.", type: "text" }],
          role: "assistant",
          source: "agent",
        })
      )
      const invalidResponseError = yield* Effect.flip(
        service.completeChatStreamEffect(context, {
          chatId: chat.id,
          responseMessageId: userMessage.id,
          streamId: stream.id,
        })
      )

      assert.ok(userParticipantError instanceof ChatInputError)
      assert.strictEqual(userParticipantError.field, "userId")
      assert.ok(agentParticipantError instanceof ChatInputError)
      assert.strictEqual(agentParticipantError.field, "agentProfileId")
      assert.ok(systemParticipantError instanceof ChatInputError)
      assert.strictEqual(systemParticipantError.field, "participantType")
      assert.ok(invalidMessageError instanceof ChatInputError)
      assert.strictEqual(invalidMessageError.field, "source")
      assert.ok(missingAgentRunError instanceof ChatInputError)
      assert.strictEqual(missingAgentRunError.field, "agentRunId")
      assert.ok(invalidResponseError instanceof ChatInputError)
      assert.strictEqual(invalidResponseError.field, "responseMessageId")
    })
  )

  it.effect("rejects writes after a chat is archived", () =>
    Effect.gen(function* () {
      const { service } = createTestChatService()
      const context = createTestContext()
      const chat = yield* service.createChatEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      yield* service.archiveChatEffect(context, {
        chatId: chat.id,
      })

      const errors = yield* Effect.all([
        expectInvalidState(
          service.archiveChatEffect(context, {
            chatId: chat.id,
          })
        ),
        expectInvalidState(
          service.addChatParticipantEffect(context, {
            chatId: chat.id,
            participantType: "user",
            userId: "user_2",
          })
        ),
        expectInvalidState(
          service.postChatMessageEffect(context, {
            chatId: chat.id,
            parts: [{ text: "Too late.", type: "text" }],
            role: "user",
            source: "human",
          })
        ),
        expectInvalidState(
          service.startChatStreamEffect(context, {
            chatId: chat.id,
          })
        ),
      ])

      assert.deepStrictEqual(
        errors.map((error) => error.resourceType),
        ["chat", "chat", "chat", "chat"]
      )
      assert.deepStrictEqual(
        errors.map((error) => error.currentStatus),
        ["archived", "archived", "archived", "archived"]
      )
    })
  )

  it.effect("allows stream failure and cancel cleanup after chat archive", () =>
    Effect.gen(function* () {
      const { service } = createTestChatService()
      const context = createTestContext()
      const chat = yield* service.createChatEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      const responseMessage = yield* service.postChatMessageEffect(context, {
        aiGenerationId: "ai_gen_1",
        chatId: chat.id,
        parts: [{ text: "Generated response.", type: "text" }],
        role: "assistant",
        source: "ai",
      })
      const streamToFail = yield* service.startChatStreamEffect(context, {
        chatId: chat.id,
      })
      const streamToCancel = yield* service.startChatStreamEffect(context, {
        chatId: chat.id,
      })
      const streamToComplete = yield* service.startChatStreamEffect(context, {
        chatId: chat.id,
      })
      yield* service.archiveChatEffect(context, {
        chatId: chat.id,
      })

      const failed = yield* service.failChatStreamEffect(context, {
        chatId: chat.id,
        errorMessage: "Archived during stream.",
        streamId: streamToFail.id,
      })
      const canceled = yield* service.cancelChatStreamEffect(context, {
        chatId: chat.id,
        streamId: streamToCancel.id,
      })
      const completeError = yield* expectInvalidState(
        service.completeChatStreamEffect(context, {
          chatId: chat.id,
          responseMessageId: responseMessage.id,
          streamId: streamToComplete.id,
        })
      )

      assert.strictEqual(failed.status, "failed")
      assert.strictEqual(canceled.status, "canceled")
      assert.strictEqual(completeError.resourceType, "chat")
      assert.strictEqual(completeError.currentStatus, "archived")
    })
  )

  it.effect("records citations and citation audit events", () =>
    Effect.gen(function* () {
      const { auditRepository, service } = createTestChatService()
      const context = createTestContext()
      const chat = yield* service.createChatEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      const message = yield* service.postChatMessageEffect(context, {
        aiGenerationId: "ai_gen_1",
        chatId: chat.id,
        parts: [{ text: "The evidence is supported.", type: "text" }],
        role: "assistant",
        source: "ai",
      })

      const citation = yield* service.recordChatMessageCitationEffect(context, {
        chatId: chat.id,
        chatMessageId: message.id,
        documentChunkId: "docchunk_1",
        documentId: "doc_1",
        documentSourceSpanId: "docspan_1",
        partIndex: 0,
        quoteHash: "sha256:quote",
        resourceId: "doc_1",
        resourceType: "document",
      })
      const invalidPartIndexError = yield* Effect.flip(
        service.recordChatMessageCitationEffect(context, {
          chatId: chat.id,
          chatMessageId: message.id,
          partIndex: 1,
          resourceId: "doc_1",
          resourceType: "document",
        })
      )
      const transcript = yield* service.getChatTranscriptEffect(context, {
        chatId: chat.id,
      })
      const citationAuditEvents = yield* auditRepository.listAuditEventsEffect({
        action: chatAuditActions.messageCitationRecorded,
        limit: 10,
        organizationId: context.organizationId,
      })

      assert.strictEqual(citation.id, "chatcite_test_1")
      assert.strictEqual(citation.documentChunkId, "docchunk_1")
      assert.strictEqual(citation.partIndex, 0)
      assert.ok(invalidPartIndexError instanceof ChatInputError)
      assert.strictEqual(invalidPartIndexError.field, "partIndex")
      assert.deepStrictEqual(
        transcript.citations.map((record) => record.id),
        [citation.id]
      )
      assert.strictEqual(citationAuditEvents[0]?.targetId, citation.id)
    })
  )

  it.effect("attaches resources to messages and includes them in the transcript", () =>
    Effect.gen(function* () {
      const { service } = createTestChatService()
      const context = createTestContext()
      const chat = yield* service.createChatEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      const message = yield* service.postChatMessageEffect(context, {
        chatId: chat.id,
        parts: [{ text: "Review this policy.", type: "text" }],
        role: "user",
        source: "human",
      })

      const attachment = yield* service.attachChatMessageResourceEffect(context, {
        chatId: chat.id,
        chatMessageId: message.id,
        label: "Security policy",
        metadata: {
          source: "unit-test",
        },
        resourceId: "doc_1",
        resourceType: "document",
      })
      const transcript = yield* service.getChatTranscriptEffect(context, {
        chatId: chat.id,
      })
      const invalidMetadataError = yield* Effect.flip(
        service.attachChatMessageResourceEffect(context, {
          chatId: chat.id,
          chatMessageId: message.id,
          metadata: ["not", "an", "object"],
          resourceId: "doc_2",
          resourceType: "document",
        })
      )

      assert.strictEqual(attachment.id, "chatatt_test_1")
      assert.strictEqual(attachment.chatMessageId, message.id)
      assert.deepStrictEqual(
        transcript.attachments.map((record) => record.id),
        [attachment.id]
      )
      assert.ok(invalidMetadataError instanceof ChatInputError)
      assert.strictEqual(invalidMetadataError.field, "metadata")
    })
  )

  it.effect("starts, completes, fails, and cancels streams with audit events", () =>
    Effect.gen(function* () {
      const { auditRepository, service } = createTestChatService()
      const context = createTestContext()
      const chat = yield* service.createChatEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      const responseMessage = yield* service.postChatMessageEffect(context, {
        agentRunId: "agent_run_1",
        aiGenerationId: "ai_gen_1",
        chatId: chat.id,
        parts: [{ text: "Streamed response.", type: "text" }],
        role: "assistant",
        source: "ai",
      })

      const streamToComplete = yield* service.startChatStreamEffect(context, {
        agentRunId: "agent_run_1",
        aiGenerationId: "ai_gen_1",
        chatId: chat.id,
      })
      const completed = yield* service.completeChatStreamEffect(context, {
        chatId: chat.id,
        responseMessageId: responseMessage.id,
        streamId: streamToComplete.id,
      })
      const completeAgainError = yield* Effect.flip(
        service.completeChatStreamEffect(context, {
          chatId: chat.id,
          responseMessageId: responseMessage.id,
          streamId: streamToComplete.id,
        })
      )
      const failCompletedError = yield* Effect.flip(
        service.failChatStreamEffect(context, {
          chatId: chat.id,
          errorMessage: "Too late.",
          streamId: streamToComplete.id,
        })
      )
      const streamToFail = yield* service.startChatStreamEffect(context, {
        chatId: chat.id,
      })
      const failed = yield* service.failChatStreamEffect(context, {
        chatId: chat.id,
        errorCode: "provider_error",
        errorMessage: "Provider failed.",
        streamId: streamToFail.id,
      })
      const streamToCancel = yield* service.startChatStreamEffect(context, {
        chatId: chat.id,
      })
      const canceled = yield* service.cancelChatStreamEffect(context, {
        chatId: chat.id,
        streamId: streamToCancel.id,
      })
      const auditEvents = yield* auditRepository.listAuditEventsEffect({
        limit: 20,
        organizationId: context.organizationId,
      })

      assert.strictEqual(streamToComplete.status, "streaming")
      assert.strictEqual(completed.status, "completed")
      assert.strictEqual(completed.responseMessageId, responseMessage.id)
      assert.ok(completeAgainError instanceof ChatInvalidStateError)
      assert.strictEqual(completeAgainError.currentStatus, "completed")
      assert.ok(failCompletedError instanceof ChatInvalidStateError)
      assert.strictEqual(failCompletedError.currentStatus, "completed")
      assert.strictEqual(failed.status, "failed")
      assert.strictEqual(failed.errorCode, "provider_error")
      assert.strictEqual(canceled.status, "canceled")
      const streamAuditActions = new Set<string>([
        chatAuditActions.streamCanceled,
        chatAuditActions.streamCompleted,
        chatAuditActions.streamFailed,
        chatAuditActions.streamStarted,
      ])

      assert.deepStrictEqual(
        auditEvents
          .filter((event) => streamAuditActions.has(event.action))
          .map((event) => event.action)
          .sort(),
        [
          chatAuditActions.streamCanceled,
          chatAuditActions.streamCompleted,
          chatAuditActions.streamFailed,
          chatAuditActions.streamStarted,
          chatAuditActions.streamStarted,
          chatAuditActions.streamStarted,
        ].sort()
      )
    })
  )

  it.effect("rejects stream completion when the response message lineage does not match", () =>
    Effect.gen(function* () {
      const { service } = createTestChatService()
      const context = createTestContext()
      const chat = yield* service.createChatEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      const wrongAiMessage = yield* service.postChatMessageEffect(context, {
        aiGenerationId: "ai_gen_other",
        chatId: chat.id,
        parts: [{ text: "Wrong AI response.", type: "text" }],
        role: "assistant",
        source: "ai",
      })
      const wrongAgentMessage = yield* service.postChatMessageEffect(context, {
        agentRunId: "agent_run_other",
        chatId: chat.id,
        parts: [{ text: "Wrong agent response.", type: "text" }],
        role: "assistant",
        source: "agent",
      })
      const aiStream = yield* service.startChatStreamEffect(context, {
        aiGenerationId: "ai_gen_stream",
        chatId: chat.id,
      })
      const agentStream = yield* service.startChatStreamEffect(context, {
        agentRunId: "agent_run_stream",
        chatId: chat.id,
      })

      const aiLineageError = yield* Effect.flip(
        service.completeChatStreamEffect(context, {
          chatId: chat.id,
          responseMessageId: wrongAiMessage.id,
          streamId: aiStream.id,
        })
      )
      const agentLineageError = yield* Effect.flip(
        service.completeChatStreamEffect(context, {
          chatId: chat.id,
          responseMessageId: wrongAgentMessage.id,
          streamId: agentStream.id,
        })
      )

      assert.ok(aiLineageError instanceof ChatInputError)
      assert.strictEqual(aiLineageError.field, "responseMessageId")
      assert.ok(agentLineageError instanceof ChatInputError)
      assert.strictEqual(agentLineageError.field, "responseMessageId")
    })
  )

  it.effect("fails child writes when the parent chat belongs to another tenant", () =>
    Effect.gen(function* () {
      const { service } = createTestChatService()
      const context = createTestContext()
      const wrongTenantContext = createTestContext({
        organizationId: "org_2",
      })
      const chat = yield* service.createChatEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      const message = yield* service.postChatMessageEffect(context, {
        chatId: chat.id,
        parts: [{ text: "Tenant-scoped message.", type: "text" }],
        role: "user",
        source: "human",
      })
      const stream = yield* service.startChatStreamEffect(context, {
        chatId: chat.id,
      })

      const errors = yield* Effect.all([
        expectNotFound(
          service.addChatParticipantEffect(wrongTenantContext, {
            chatId: chat.id,
            participantType: "user",
            userId: "user_2",
          })
        ),
        expectNotFound(
          service.postChatMessageEffect(wrongTenantContext, {
            chatId: chat.id,
            parts: [{ text: "Cross-tenant message.", type: "text" }],
            role: "user",
            source: "human",
          })
        ),
        expectNotFound(
          service.recordChatMessageCitationEffect(wrongTenantContext, {
            chatId: chat.id,
            chatMessageId: message.id,
            resourceId: "doc_1",
            resourceType: "document",
          })
        ),
        expectNotFound(
          service.startChatStreamEffect(wrongTenantContext, {
            chatId: chat.id,
          })
        ),
        expectNotFound(
          service.completeChatStreamEffect(wrongTenantContext, {
            chatId: chat.id,
            responseMessageId: message.id,
            streamId: stream.id,
          })
        ),
        expectNotFound(
          service.failChatStreamEffect(wrongTenantContext, {
            chatId: chat.id,
            errorMessage: "Cross-tenant failure.",
            streamId: stream.id,
          })
        ),
      ])

      assert.deepStrictEqual(
        errors.map((error) => error.resourceType),
        ["chat", "chat", "chat", "chat", "chat", "chat"]
      )
    })
  )

  it.effect("writes audit events on success and fails loudly when audit is unavailable", () =>
    Effect.gen(function* () {
      const { auditRepository, service } = createTestChatService()
      const context = createTestContext({
        context: {
          correlationId: "corr_1",
          requestId: "req_1",
        },
      })
      const chat = yield* service.createChatEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      const message = yield* service.postChatMessageEffect(context, {
        chatId: chat.id,
        parts: [{ text: "Audit this message.", type: "text" }],
        role: "user",
        source: "human",
      })
      const messageAuditEvents = yield* auditRepository.listAuditEventsEffect({
        action: chatAuditActions.messagePosted,
        limit: 10,
        organizationId: context.organizationId,
      })

      const failingRepository = createMemoryChatRepository()
      const failingService = createChatService({
        audit: createAuditService({
          getRepository: () => Promise.reject(new Error("audit unavailable")),
        }),
        createChatId: () => "chat_audit_failure",
        getRepository: () => failingRepository,
        now: () => chatTestDate,
        persistenceMode: "direct",
      })
      const auditError = yield* Effect.flip(
        failingService.createChatEffect(createTestContext(), {
          ownerUserId: "user_1",
          title: "Audit failure",
        })
      )

      assert.strictEqual(messageAuditEvents[0]?.targetId, message.id)
      assert.strictEqual(messageAuditEvents[0]?.correlationId, "corr_1")
      assert.ok(auditError instanceof ChatAuditRecordError)
    })
  )
})

function expectNotFound(effect: Effect.Effect<unknown, ChatServiceError>) {
  return Effect.flip(effect).pipe(
    Effect.flatMap((error) => {
      if (error instanceof ChatNotFoundError) {
        return Effect.succeed(error)
      }

      return Effect.fail(error)
    })
  )
}

function expectInvalidState(effect: Effect.Effect<unknown, ChatServiceError>) {
  return Effect.flip(effect).pipe(
    Effect.flatMap((error) => {
      if (error instanceof ChatInvalidStateError) {
        return Effect.succeed(error)
      }

      return Effect.fail(error)
    })
  )
}

function createTestChatService(
  executionLinks: ChatExecutionLinkValidator = {
    validateEffect: () => Effect.void,
  }
) {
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
    createAttachmentId: createSequenceId("chatatt_test"),
    createCitationId: createSequenceId("chatcite_test"),
    createChatId: createSequenceId("chat_test"),
    createMessageId: createSequenceId("chatmsg_test"),
    createParticipantId: createSequenceId("chatpart_test"),
    createStreamId: createSequenceId("chatstream_test"),
    executionLinks,
    getRepository: () => repository,
    linkedResources: createAllowAllLinkedResourceValidator(),
    now: () => chatTestDate,
    persistenceMode: "direct",
  })

  return {
    auditRepository,
    repository,
    service,
  }
}

function createAllowAllLinkedResourceValidator(): ChatLinkedResourceValidator {
  return {
    validateAttachmentEffect: () => Effect.void,
    validateCitationEffect: () => Effect.void,
  }
}

function createTestContext(
  overrides: Partial<ChatOrganizationContext> = {}
): ChatOrganizationContext {
  const organizationId = overrides.organizationId ?? "org_1"
  const actor = overrides.actor ?? {
    id: "user_1",
    type: "user",
  }

  return {
    actor,
    authorization: createTestAuthorization(actor, organizationId),
    organizationId,
    ...overrides,
  }
}

function createTestAuthorization(
  actor: ChatActor,
  organizationId: string
): ChatAccessAuthorizationInput {
  if (actor.type === "api_key") {
    return {
      actor: {
        apiKeyId: actor.id ?? "key_1",
        configId: null,
        environment: null,
        organizationId,
        type: "api_key",
      },
      permissionGrants: createTestPermissionGrants(),
    }
  }

  return {
    actor: {
      organizationId,
      type: "user",
      userId: actor.id ?? "user_1",
    },
    permissionGrants: createTestPermissionGrants(),
  }
}

function createTestPermissionGrants() {
  return [
    { permissions: ["create", "read", "update"], resource: "chat" },
    { permissions: ["create"], resource: "chat_message" },
    { permissions: ["read"], resource: "chat_message" },
    { permissions: ["create"], resource: "chat_message_attachment" },
    { permissions: ["create"], resource: "chat_message_citation" },
    { permissions: ["create"], resource: "chat_participant" },
    { permissions: ["create", "update"], resource: "chat_stream" },
  ]
}

function createSequenceId(prefix: string): () => string {
  let index = 0

  return () => {
    index += 1

    return `${prefix}_${index}`
  }
}
