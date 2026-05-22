import { Effect } from "effect"

import { recordConversationStreamAuditEffect } from "../audit/index.js"
import {
  ensureConversationActiveEffect,
  ensureConversationInContextEffect,
  failInvalidStreamTransitionEffect,
  getConversationMessageRecordEffect,
  getConversationRecordEffect,
  normalizeContextEffect,
  normalizeOptionalTextEffect,
  normalizeRequiredTextEffect,
  resolveWorkspaceIdEffect,
  validateStreamResponseMessageEffect,
} from "./context.js"
import type { ChatServiceDependencies } from "./dependencies.js"
import type {
  CancelChatStreamInput,
  ChatOrganizationContext,
  ChatService,
  CompleteChatStreamInput,
  FailChatStreamInput,
  StartChatStreamInput,
} from "./types.js"

export function createStreamOperations(
  dependencies: ChatServiceDependencies
): Pick<
  ChatService,
  | "cancelConversationStreamEffect"
  | "completeConversationStreamEffect"
  | "failConversationStreamEffect"
  | "startConversationStreamEffect"
> {
  const startConversationStreamEffect = Effect.fn("chat.service.startStream")(function* (
    context: ChatOrganizationContext,
    input: StartChatStreamInput
  ) {
    const normalizedContext = yield* normalizeContextEffect(context)
    const repository = yield* dependencies.resolveRepositoryEffect()
    const conversation = yield* getConversationRecordEffect(repository, {
      conversationId: input.conversationId,
      organizationId: normalizedContext.organizationId,
    })
    yield* ensureConversationInContextEffect(normalizedContext, conversation)
    yield* ensureConversationActiveEffect(conversation, "start stream on")
    const startedAt = dependencies.now()
    const stream = yield* repository.startConversationStreamEffect({
      agentRunId: yield* normalizeOptionalTextEffect("agentRunId", input.agentRunId),
      aiGenerationId: yield* normalizeOptionalTextEffect("aiGenerationId", input.aiGenerationId),
      conversationId: conversation.id,
      createdAt: startedAt,
      id: yield* normalizeRequiredTextEffect("streamId", dependencies.createStreamId()),
      organizationId: conversation.organizationId,
      startedAt,
      updatedAt: startedAt,
      workspaceId: yield* resolveWorkspaceIdEffect(
        normalizedContext,
        input.workspaceId,
        conversation
      ),
    })

    yield* recordConversationStreamAuditEffect(dependencies.auditService, {
      action: "started",
      actor: normalizedContext.actor,
      context: normalizedContext.auditContext,
      stream,
    })

    return stream
  })

  const completeConversationStreamEffect = Effect.fn("chat.service.completeStream")(function* (
    context: ChatOrganizationContext,
    input: CompleteChatStreamInput
  ) {
    const normalizedContext = yield* normalizeContextEffect(context)
    const repository = yield* dependencies.resolveRepositoryEffect()

    const conversation = yield* getConversationRecordEffect(repository, {
      conversationId: input.conversationId,
      organizationId: normalizedContext.organizationId,
    })
    yield* ensureConversationInContextEffect(normalizedContext, conversation)
    yield* ensureConversationActiveEffect(conversation, "complete stream on")
    const responseMessage = yield* getConversationMessageRecordEffect(repository, {
      conversationId: input.conversationId,
      conversationMessageId: input.responseMessageId,
      organizationId: normalizedContext.organizationId,
    })
    yield* validateStreamResponseMessageEffect(responseMessage)
    const streamId = yield* normalizeRequiredTextEffect("streamId", input.streamId)
    const stream = yield* repository.completeConversationStreamEffect({
      completedAt: dependencies.now(),
      conversationId: conversation.id,
      organizationId: conversation.organizationId,
      responseMessageId: responseMessage.id,
      streamId,
    })

    if (!stream) {
      return yield* failInvalidStreamTransitionEffect(repository, {
        conversationId: input.conversationId,
        organizationId: normalizedContext.organizationId,
        streamId,
        transition: "complete",
      })
    }

    yield* recordConversationStreamAuditEffect(dependencies.auditService, {
      action: "completed",
      actor: normalizedContext.actor,
      context: normalizedContext.auditContext,
      stream,
    })

    return stream
  })

  const failConversationStreamEffect = Effect.fn("chat.service.failStream")(function* (
    context: ChatOrganizationContext,
    input: FailChatStreamInput
  ) {
    const normalizedContext = yield* normalizeContextEffect(context)
    const repository = yield* dependencies.resolveRepositoryEffect()

    const conversation = yield* getConversationRecordEffect(repository, {
      conversationId: input.conversationId,
      organizationId: normalizedContext.organizationId,
    })
    yield* ensureConversationInContextEffect(normalizedContext, conversation)
    const streamId = yield* normalizeRequiredTextEffect("streamId", input.streamId)
    const stream = yield* repository.failConversationStreamEffect({
      conversationId: conversation.id,
      errorCode: yield* normalizeOptionalTextEffect("errorCode", input.errorCode),
      errorMessage: yield* normalizeRequiredTextEffect("errorMessage", input.errorMessage),
      failedAt: dependencies.now(),
      organizationId: conversation.organizationId,
      streamId,
    })

    if (!stream) {
      return yield* failInvalidStreamTransitionEffect(repository, {
        conversationId: input.conversationId,
        organizationId: normalizedContext.organizationId,
        streamId,
        transition: "fail",
      })
    }

    yield* recordConversationStreamAuditEffect(dependencies.auditService, {
      action: "failed",
      actor: normalizedContext.actor,
      context: normalizedContext.auditContext,
      stream,
    })

    return stream
  })

  const cancelConversationStreamEffect = Effect.fn("chat.service.cancelStream")(function* (
    context: ChatOrganizationContext,
    input: CancelChatStreamInput
  ) {
    const normalizedContext = yield* normalizeContextEffect(context)
    const repository = yield* dependencies.resolveRepositoryEffect()

    const conversation = yield* getConversationRecordEffect(repository, {
      conversationId: input.conversationId,
      organizationId: normalizedContext.organizationId,
    })
    yield* ensureConversationInContextEffect(normalizedContext, conversation)
    const streamId = yield* normalizeRequiredTextEffect("streamId", input.streamId)
    const stream = yield* repository.cancelConversationStreamEffect({
      canceledAt: dependencies.now(),
      conversationId: conversation.id,
      organizationId: conversation.organizationId,
      streamId,
    })

    if (!stream) {
      return yield* failInvalidStreamTransitionEffect(repository, {
        conversationId: input.conversationId,
        organizationId: normalizedContext.organizationId,
        streamId,
        transition: "cancel",
      })
    }

    yield* recordConversationStreamAuditEffect(dependencies.auditService, {
      action: "canceled",
      actor: normalizedContext.actor,
      context: normalizedContext.auditContext,
      stream,
    })

    return stream
  })

  return {
    cancelConversationStreamEffect,
    completeConversationStreamEffect,
    failConversationStreamEffect,
    startConversationStreamEffect,
  }
}
