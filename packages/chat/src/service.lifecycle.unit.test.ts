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
import { createChatService, type ChatOrganizationContext } from "./service/index.js"
import { chatTestDate, createMemoryChatRepository } from "./testing/index.js"

describe("chat service lifecycle package tests", () => {
  it.effect("creates, lists, fetches, and archives conversations", () =>
    Effect.gen(function* () {
      const { auditRepository, service } = createTestChatService()
      const context = createTestContext()

      const conversation = yield* service.createConversationEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
        visibility: "organization",
      })
      const activeConversations = yield* service.listConversationsEffect(context, {
        status: "active",
      })
      const fetched = yield* service.getConversationEffect(context, {
        conversationId: conversation.id,
      })
      const archived = yield* service.archiveConversationEffect(context, {
        conversationId: conversation.id,
      })
      const auditEvents = yield* auditRepository.listAuditEventsEffect({
        limit: 10,
        organizationId: context.organizationId,
      })

      assert.strictEqual(conversation.id, "conv_test_1")
      assert.strictEqual(conversation.status, "active")
      assert.strictEqual(conversation.visibility, "organization")
      assert.deepStrictEqual(
        activeConversations.map((record) => record.id),
        [conversation.id]
      )
      assert.strictEqual(fetched.id, conversation.id)
      assert.strictEqual(archived.status, "archived")
      assert.deepStrictEqual(
        auditEvents.map((event) => event.action).sort(),
        [chatAuditActions.conversationArchived, chatAuditActions.conversationCreated].sort()
      )
    })
  )

  it.effect("adds participants to the organization-scoped transcript", () =>
    Effect.gen(function* () {
      const { service } = createTestChatService()
      const context = createTestContext()
      const conversation = yield* service.createConversationEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
      })

      const participant = yield* service.addConversationParticipantEffect(context, {
        conversationId: conversation.id,
        displayName: "Primary reviewer",
        participantType: "user",
        userId: "user_1",
      })
      const transcript = yield* service.getConversationTranscriptEffect(context, {
        conversationId: conversation.id,
      })

      assert.strictEqual(participant.id, "convpart_test_1")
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
      const conversation = yield* service.createConversationEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      const parts = [{ text: "Summarize this evidence.", type: "text" }]

      const userMessage = yield* service.postConversationMessageEffect(context, {
        conversationId: conversation.id,
        parts,
        role: "user",
        source: "human",
      })
      const firstPart = parts[0]

      assert.ok(firstPart)
      firstPart.text = "Mutated after append."

      const assistantMessage = yield* service.postConversationMessageEffect(context, {
        aiGenerationId: "ai_gen_1",
        conversationId: conversation.id,
        parts: [{ text: "The evidence is supported.", type: "text" }],
        role: "assistant",
        source: "ai",
      })
      const transcript = yield* service.getConversationTranscriptEffect(context, {
        conversationId: conversation.id,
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

  it.effect("keeps child workspace scope tied to the parent conversation", () =>
    Effect.gen(function* () {
      const { service } = createTestChatService()
      const workspaceContext = createTestContext({
        workspaceId: "workspace_context",
      })
      const organizationConversation = yield* service.createConversationEffect(
        createTestContext(),
        {
          ownerUserId: "user_1",
          title: "Organization-level review",
          workspaceId: null,
        }
      )
      const scopedOrgCreateError = yield* Effect.flip(
        service.createConversationEffect(workspaceContext, {
          ownerUserId: "user_1",
          title: "Invalid organization-level review",
          workspaceId: null,
        })
      )
      const organizationMessage = yield* service.postConversationMessageEffect(
        createTestContext(),
        {
          conversationId: organizationConversation.id,
          parts: [{ text: "Keep this organization-scoped.", type: "text" }],
          role: "user",
          source: "human",
        }
      )
      const scopedOrgReadError = yield* Effect.flip(
        service.getConversationEffect(workspaceContext, {
          conversationId: organizationConversation.id,
        })
      )
      const workspaceConversation = yield* service.createConversationEffect(workspaceContext, {
        ownerUserId: "user_1",
        title: "Workspace review",
      })
      const workspaceMessage = yield* service.postConversationMessageEffect(workspaceContext, {
        conversationId: workspaceConversation.id,
        parts: [{ text: "Keep this workspace-scoped.", type: "text" }],
        role: "user",
        source: "human",
      })
      const forkedWorkspaceConversation = yield* service.createConversationEffect(
        workspaceContext,
        {
          forkedFromConversationId: workspaceConversation.id,
          ownerUserId: "user_1",
          title: "Forked workspace review",
        }
      )
      yield* service.createConversationEffect(createTestContext(), {
        ownerUserId: "user_1",
        title: "Other workspace review",
        workspaceId: "other_workspace",
      })
      const scopedConversations = yield* service.listConversationsEffect(workspaceContext)
      const mismatchError = yield* Effect.flip(
        service.postConversationMessageEffect(workspaceContext, {
          conversationId: workspaceConversation.id,
          parts: [{ text: "Wrong workspace.", type: "text" }],
          role: "user",
          source: "human",
          workspaceId: "other_workspace",
        })
      )
      const forkOrgError = yield* Effect.flip(
        service.createConversationEffect(workspaceContext, {
          forkedFromConversationId: organizationConversation.id,
          ownerUserId: "user_1",
          title: "Invalid fork",
        })
      )
      const forkMismatchError = yield* Effect.flip(
        service.createConversationEffect(createTestContext(), {
          forkedFromConversationId: workspaceConversation.id,
          ownerUserId: "user_1",
          title: "Invalid workspace fork",
          workspaceId: "other_workspace",
        })
      )

      assert.strictEqual(organizationConversation.workspaceId, null)
      assert.strictEqual(organizationMessage.workspaceId, null)
      assert.ok(scopedOrgCreateError instanceof ChatInputError)
      assert.ok(scopedOrgReadError instanceof ChatNotFoundError)
      assert.strictEqual(workspaceConversation.workspaceId, "workspace_context")
      assert.strictEqual(workspaceMessage.workspaceId, "workspace_context")
      assert.strictEqual(forkedWorkspaceConversation.workspaceId, "workspace_context")
      assert.strictEqual(
        forkedWorkspaceConversation.forkedFromConversationId,
        workspaceConversation.id
      )
      assert.deepStrictEqual(
        scopedConversations.map((record) => record.id).sort(),
        [workspaceConversation.id, forkedWorkspaceConversation.id].sort()
      )
      assert.ok(mismatchError instanceof ChatInputError)
      assert.strictEqual(mismatchError.field, "workspaceId")
      assert.ok(forkOrgError instanceof ChatNotFoundError)
      assert.ok(forkMismatchError instanceof ChatInputError)
      assert.strictEqual(forkMismatchError.field, "workspaceId")
    })
  )

  it.effect("rejects invalid participants, message sources, and stream responses", () =>
    Effect.gen(function* () {
      const { service } = createTestChatService()
      const context = createTestContext()
      const conversation = yield* service.createConversationEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      const userParticipantError = yield* Effect.flip(
        service.addConversationParticipantEffect(context, {
          conversationId: conversation.id,
          participantType: "user",
        })
      )
      const agentParticipantError = yield* Effect.flip(
        service.addConversationParticipantEffect(context, {
          conversationId: conversation.id,
          participantType: "agent",
          userId: "user_1",
        })
      )
      const systemParticipantError = yield* Effect.flip(
        service.addConversationParticipantEffect(context, {
          conversationId: conversation.id,
          participantType: "system",
          userId: "user_1",
        })
      )
      const userMessage = yield* service.postConversationMessageEffect(context, {
        conversationId: conversation.id,
        parts: [{ text: "Human request.", type: "text" }],
        role: "user",
        source: "human",
      })
      const stream = yield* service.startConversationStreamEffect(context, {
        conversationId: conversation.id,
      })
      const invalidMessageError = yield* Effect.flip(
        service.postConversationMessageEffect(context, {
          conversationId: conversation.id,
          parts: [{ text: "Wrong source.", type: "text" }],
          role: "assistant",
          source: "human",
        })
      )
      const missingAgentRunError = yield* Effect.flip(
        service.postConversationMessageEffect(context, {
          conversationId: conversation.id,
          parts: [{ text: "Agent response.", type: "text" }],
          role: "assistant",
          source: "agent",
        })
      )
      const invalidResponseError = yield* Effect.flip(
        service.completeConversationStreamEffect(context, {
          conversationId: conversation.id,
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

  it.effect("rejects writes after a conversation is archived", () =>
    Effect.gen(function* () {
      const { service } = createTestChatService()
      const context = createTestContext()
      const conversation = yield* service.createConversationEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      yield* service.archiveConversationEffect(context, {
        conversationId: conversation.id,
      })

      const errors = yield* Effect.all([
        expectInvalidState(
          service.archiveConversationEffect(context, {
            conversationId: conversation.id,
          })
        ),
        expectInvalidState(
          service.addConversationParticipantEffect(context, {
            conversationId: conversation.id,
            participantType: "user",
            userId: "user_2",
          })
        ),
        expectInvalidState(
          service.postConversationMessageEffect(context, {
            conversationId: conversation.id,
            parts: [{ text: "Too late.", type: "text" }],
            role: "user",
            source: "human",
          })
        ),
        expectInvalidState(
          service.startConversationStreamEffect(context, {
            conversationId: conversation.id,
          })
        ),
      ])

      assert.deepStrictEqual(
        errors.map((error) => error.resourceType),
        ["conversation", "conversation", "conversation", "conversation"]
      )
      assert.deepStrictEqual(
        errors.map((error) => error.currentStatus),
        ["archived", "archived", "archived", "archived"]
      )
    })
  )

  it.effect("allows stream failure and cancel cleanup after conversation archive", () =>
    Effect.gen(function* () {
      const { service } = createTestChatService()
      const context = createTestContext()
      const conversation = yield* service.createConversationEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      const responseMessage = yield* service.postConversationMessageEffect(context, {
        aiGenerationId: "ai_gen_1",
        conversationId: conversation.id,
        parts: [{ text: "Generated response.", type: "text" }],
        role: "assistant",
        source: "ai",
      })
      const streamToFail = yield* service.startConversationStreamEffect(context, {
        conversationId: conversation.id,
      })
      const streamToCancel = yield* service.startConversationStreamEffect(context, {
        conversationId: conversation.id,
      })
      const streamToComplete = yield* service.startConversationStreamEffect(context, {
        conversationId: conversation.id,
      })
      yield* service.archiveConversationEffect(context, {
        conversationId: conversation.id,
      })

      const failed = yield* service.failConversationStreamEffect(context, {
        conversationId: conversation.id,
        errorMessage: "Archived during stream.",
        streamId: streamToFail.id,
      })
      const canceled = yield* service.cancelConversationStreamEffect(context, {
        conversationId: conversation.id,
        streamId: streamToCancel.id,
      })
      const completeError = yield* expectInvalidState(
        service.completeConversationStreamEffect(context, {
          conversationId: conversation.id,
          responseMessageId: responseMessage.id,
          streamId: streamToComplete.id,
        })
      )

      assert.strictEqual(failed.status, "failed")
      assert.strictEqual(canceled.status, "canceled")
      assert.strictEqual(completeError.resourceType, "conversation")
      assert.strictEqual(completeError.currentStatus, "archived")
    })
  )

  it.effect("records citations and citation audit events", () =>
    Effect.gen(function* () {
      const { auditRepository, service } = createTestChatService()
      const context = createTestContext()
      const conversation = yield* service.createConversationEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      const message = yield* service.postConversationMessageEffect(context, {
        aiGenerationId: "ai_gen_1",
        conversationId: conversation.id,
        parts: [{ text: "The evidence is supported.", type: "text" }],
        role: "assistant",
        source: "ai",
      })

      const citation = yield* service.recordConversationMessageCitationEffect(context, {
        conversationId: conversation.id,
        conversationMessageId: message.id,
        documentChunkId: "docchunk_1",
        documentId: "doc_1",
        documentSourceSpanId: "docspan_1",
        partIndex: 0,
        quoteHash: "sha256:quote",
        resourceId: "doc_1",
        resourceType: "document",
      })
      const transcript = yield* service.getConversationTranscriptEffect(context, {
        conversationId: conversation.id,
      })
      const citationAuditEvents = yield* auditRepository.listAuditEventsEffect({
        action: chatAuditActions.messageCitationRecorded,
        limit: 10,
        organizationId: context.organizationId,
      })

      assert.strictEqual(citation.id, "convcite_test_1")
      assert.strictEqual(citation.documentChunkId, "docchunk_1")
      assert.strictEqual(citation.partIndex, 0)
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
      const conversation = yield* service.createConversationEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      const message = yield* service.postConversationMessageEffect(context, {
        conversationId: conversation.id,
        parts: [{ text: "Review this policy.", type: "text" }],
        role: "user",
        source: "human",
      })

      const attachment = yield* service.attachConversationMessageResourceEffect(context, {
        conversationId: conversation.id,
        conversationMessageId: message.id,
        label: "Security policy",
        metadata: {
          source: "unit-test",
        },
        resourceId: "doc_1",
        resourceType: "document",
      })
      const transcript = yield* service.getConversationTranscriptEffect(context, {
        conversationId: conversation.id,
      })
      const invalidMetadataError = yield* Effect.flip(
        service.attachConversationMessageResourceEffect(context, {
          conversationId: conversation.id,
          conversationMessageId: message.id,
          metadata: ["not", "an", "object"],
          resourceId: "doc_2",
          resourceType: "document",
        })
      )

      assert.strictEqual(attachment.id, "convatt_test_1")
      assert.strictEqual(attachment.conversationMessageId, message.id)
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
      const conversation = yield* service.createConversationEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      const responseMessage = yield* service.postConversationMessageEffect(context, {
        aiGenerationId: "ai_gen_1",
        conversationId: conversation.id,
        parts: [{ text: "Streamed response.", type: "text" }],
        role: "assistant",
        source: "ai",
      })

      const streamToComplete = yield* service.startConversationStreamEffect(context, {
        agentRunId: "agent_run_1",
        aiGenerationId: "ai_gen_1",
        conversationId: conversation.id,
      })
      const completed = yield* service.completeConversationStreamEffect(context, {
        conversationId: conversation.id,
        responseMessageId: responseMessage.id,
        streamId: streamToComplete.id,
      })
      const completeAgainError = yield* Effect.flip(
        service.completeConversationStreamEffect(context, {
          conversationId: conversation.id,
          responseMessageId: responseMessage.id,
          streamId: streamToComplete.id,
        })
      )
      const failCompletedError = yield* Effect.flip(
        service.failConversationStreamEffect(context, {
          conversationId: conversation.id,
          errorMessage: "Too late.",
          streamId: streamToComplete.id,
        })
      )
      const streamToFail = yield* service.startConversationStreamEffect(context, {
        conversationId: conversation.id,
      })
      const failed = yield* service.failConversationStreamEffect(context, {
        conversationId: conversation.id,
        errorCode: "provider_error",
        errorMessage: "Provider failed.",
        streamId: streamToFail.id,
      })
      const streamToCancel = yield* service.startConversationStreamEffect(context, {
        conversationId: conversation.id,
      })
      const canceled = yield* service.cancelConversationStreamEffect(context, {
        conversationId: conversation.id,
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

  it.effect("fails child writes when the parent conversation belongs to another tenant", () =>
    Effect.gen(function* () {
      const { service } = createTestChatService()
      const context = createTestContext()
      const wrongTenantContext = createTestContext({
        organizationId: "org_2",
      })
      const conversation = yield* service.createConversationEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      const message = yield* service.postConversationMessageEffect(context, {
        conversationId: conversation.id,
        parts: [{ text: "Tenant-scoped message.", type: "text" }],
        role: "user",
        source: "human",
      })
      const stream = yield* service.startConversationStreamEffect(context, {
        conversationId: conversation.id,
      })

      const errors = yield* Effect.all([
        expectNotFound(
          service.addConversationParticipantEffect(wrongTenantContext, {
            conversationId: conversation.id,
            participantType: "user",
            userId: "user_2",
          })
        ),
        expectNotFound(
          service.postConversationMessageEffect(wrongTenantContext, {
            conversationId: conversation.id,
            parts: [{ text: "Cross-tenant message.", type: "text" }],
            role: "user",
            source: "human",
          })
        ),
        expectNotFound(
          service.recordConversationMessageCitationEffect(wrongTenantContext, {
            conversationId: conversation.id,
            conversationMessageId: message.id,
            resourceId: "doc_1",
            resourceType: "document",
          })
        ),
        expectNotFound(
          service.startConversationStreamEffect(wrongTenantContext, {
            conversationId: conversation.id,
          })
        ),
        expectNotFound(
          service.completeConversationStreamEffect(wrongTenantContext, {
            conversationId: conversation.id,
            responseMessageId: message.id,
            streamId: stream.id,
          })
        ),
        expectNotFound(
          service.failConversationStreamEffect(wrongTenantContext, {
            conversationId: conversation.id,
            errorMessage: "Cross-tenant failure.",
            streamId: stream.id,
          })
        ),
      ])

      assert.deepStrictEqual(
        errors.map((error) => error.resourceType),
        [
          "conversation",
          "conversation",
          "conversation",
          "conversation",
          "conversation",
          "conversation",
        ]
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
      const conversation = yield* service.createConversationEffect(context, {
        ownerUserId: "user_1",
        title: "Evidence review",
      })
      const message = yield* service.postConversationMessageEffect(context, {
        conversationId: conversation.id,
        parts: [{ text: "Audit this message.", type: "text" }],
        role: "user",
        source: "human",
      })
      const messageAuditEvents = yield* auditRepository.listAuditEventsEffect({
        action: chatAuditActions.messagePosted,
        limit: 10,
        organizationId: context.organizationId,
      })

      const failingService = createChatService({
        audit: createAuditService({
          getRepository: () => Promise.reject(new Error("audit unavailable")),
        }),
        createConversationId: () => "conv_audit_failure",
        getRepository: () => createMemoryChatRepository(),
        now: () => chatTestDate,
      })
      const auditError = yield* Effect.flip(
        failingService.createConversationEffect(createTestContext(), {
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
