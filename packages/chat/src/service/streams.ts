import { Effect } from "effect"

import { recordChatStreamAuditEffect } from "../audit/index.js"
import {
  ensureChatActiveEffect,
  ensureChatInContextEffect,
  failInvalidStreamTransitionEffect,
  getChatMessageRecordEffect,
  getChatRecordEffect,
  getChatStreamRecordEffect,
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
  | "cancelChatStreamEffect"
  | "completeChatStreamEffect"
  | "failChatStreamEffect"
  | "startChatStreamEffect"
> {
  const startChatStreamEffect = Effect.fn("chat.service.startStream")(function* (
    context: ChatOrganizationContext,
    input: StartChatStreamInput
  ) {
    const normalizedContext = yield* normalizeContextEffect(context)
    const repository = yield* dependencies.resolveRepositoryEffect()
    const chat = yield* getChatRecordEffect(repository, {
      chatId: input.chatId,
      organizationId: normalizedContext.organizationId,
    })
    yield* ensureChatInContextEffect(normalizedContext, chat)
    yield* ensureChatActiveEffect(chat, "start stream on")
    const startedAt = dependencies.now()
    const stream = yield* repository.startChatStreamEffect({
      agentRunId: yield* normalizeOptionalTextEffect("agentRunId", input.agentRunId),
      aiGenerationId: yield* normalizeOptionalTextEffect("aiGenerationId", input.aiGenerationId),
      chatId: chat.id,
      createdAt: startedAt,
      id: yield* normalizeRequiredTextEffect("streamId", dependencies.createStreamId()),
      organizationId: chat.organizationId,
      startedAt,
      updatedAt: startedAt,
      workspaceId: yield* resolveWorkspaceIdEffect(normalizedContext, input.workspaceId, chat),
    })

    yield* recordChatStreamAuditEffect(dependencies.auditService, {
      action: "started",
      actor: normalizedContext.actor,
      context: normalizedContext.auditContext,
      stream,
    })

    return stream
  })

  const completeChatStreamEffect = Effect.fn("chat.service.completeStream")(function* (
    context: ChatOrganizationContext,
    input: CompleteChatStreamInput
  ) {
    const normalizedContext = yield* normalizeContextEffect(context)
    const repository = yield* dependencies.resolveRepositoryEffect()

    const chat = yield* getChatRecordEffect(repository, {
      chatId: input.chatId,
      organizationId: normalizedContext.organizationId,
    })
    yield* ensureChatInContextEffect(normalizedContext, chat)
    yield* ensureChatActiveEffect(chat, "complete stream on")
    const streamId = yield* normalizeRequiredTextEffect("streamId", input.streamId)
    const streamRecord = yield* getChatStreamRecordEffect(repository, {
      chatId: input.chatId,
      organizationId: normalizedContext.organizationId,
      streamId,
    })
    const responseMessage = yield* getChatMessageRecordEffect(repository, {
      chatId: input.chatId,
      chatMessageId: input.responseMessageId,
      organizationId: normalizedContext.organizationId,
    })
    yield* validateStreamResponseMessageEffect({
      message: responseMessage,
      stream: streamRecord,
    })
    const stream = yield* repository.completeChatStreamEffect({
      completedAt: dependencies.now(),
      chatId: chat.id,
      organizationId: chat.organizationId,
      responseMessageId: responseMessage.id,
      streamId,
    })

    if (!stream) {
      return yield* failInvalidStreamTransitionEffect(repository, {
        chatId: input.chatId,
        organizationId: normalizedContext.organizationId,
        streamId,
        transition: "complete",
      })
    }

    yield* recordChatStreamAuditEffect(dependencies.auditService, {
      action: "completed",
      actor: normalizedContext.actor,
      context: normalizedContext.auditContext,
      stream,
    })

    return stream
  })

  const failChatStreamEffect = Effect.fn("chat.service.failStream")(function* (
    context: ChatOrganizationContext,
    input: FailChatStreamInput
  ) {
    const normalizedContext = yield* normalizeContextEffect(context)
    const repository = yield* dependencies.resolveRepositoryEffect()

    const chat = yield* getChatRecordEffect(repository, {
      chatId: input.chatId,
      organizationId: normalizedContext.organizationId,
    })
    yield* ensureChatInContextEffect(normalizedContext, chat)
    const streamId = yield* normalizeRequiredTextEffect("streamId", input.streamId)
    const stream = yield* repository.failChatStreamEffect({
      chatId: chat.id,
      errorCode: yield* normalizeOptionalTextEffect("errorCode", input.errorCode),
      errorMessage: yield* normalizeRequiredTextEffect("errorMessage", input.errorMessage),
      failedAt: dependencies.now(),
      organizationId: chat.organizationId,
      streamId,
    })

    if (!stream) {
      return yield* failInvalidStreamTransitionEffect(repository, {
        chatId: input.chatId,
        organizationId: normalizedContext.organizationId,
        streamId,
        transition: "fail",
      })
    }

    yield* recordChatStreamAuditEffect(dependencies.auditService, {
      action: "failed",
      actor: normalizedContext.actor,
      context: normalizedContext.auditContext,
      stream,
    })

    return stream
  })

  const cancelChatStreamEffect = Effect.fn("chat.service.cancelStream")(function* (
    context: ChatOrganizationContext,
    input: CancelChatStreamInput
  ) {
    const normalizedContext = yield* normalizeContextEffect(context)
    const repository = yield* dependencies.resolveRepositoryEffect()

    const chat = yield* getChatRecordEffect(repository, {
      chatId: input.chatId,
      organizationId: normalizedContext.organizationId,
    })
    yield* ensureChatInContextEffect(normalizedContext, chat)
    const streamId = yield* normalizeRequiredTextEffect("streamId", input.streamId)
    const stream = yield* repository.cancelChatStreamEffect({
      canceledAt: dependencies.now(),
      chatId: chat.id,
      organizationId: chat.organizationId,
      streamId,
    })

    if (!stream) {
      return yield* failInvalidStreamTransitionEffect(repository, {
        chatId: input.chatId,
        organizationId: normalizedContext.organizationId,
        streamId,
        transition: "cancel",
      })
    }

    yield* recordChatStreamAuditEffect(dependencies.auditService, {
      action: "canceled",
      actor: normalizedContext.actor,
      context: normalizedContext.auditContext,
      stream,
    })

    return stream
  })

  return {
    cancelChatStreamEffect,
    completeChatStreamEffect,
    failChatStreamEffect,
    startChatStreamEffect,
  }
}
