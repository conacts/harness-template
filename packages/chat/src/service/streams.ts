import { Effect } from "effect"

import { requireChatActionAccessEffect } from "../access.js"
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
    yield* requireChatActionAccessEffect({
      actionId: "chats.stream.start",
      authorization: normalizedContext.authorization,
      organizationId: normalizedContext.organizationId,
      workspaceId: normalizedContext.workspaceId,
    })
    const startedAt = dependencies.now()
    const agentRunId = yield* normalizeOptionalTextEffect("agentRunId", input.agentRunId)
    const aiGenerationId = yield* normalizeOptionalTextEffect(
      "aiGenerationId",
      input.aiGenerationId
    )
    const streamId = yield* normalizeRequiredTextEffect("streamId", dependencies.createStreamId())

    const resolvedRepository = yield* dependencies.resolveRepositoryEffect()
    const currentChat = yield* getChatRecordEffect(resolvedRepository, {
      chatId: input.chatId,
      organizationId: normalizedContext.organizationId,
    })
    yield* ensureChatInContextEffect(normalizedContext, currentChat)
    yield* ensureChatActiveEffect(currentChat, "start stream on")
    const resolvedWorkspaceId = yield* resolveWorkspaceIdEffect(
      normalizedContext,
      input.workspaceId,
      currentChat
    )
    yield* dependencies.executionLinks.validateEffect({
      agentRunId,
      aiGenerationId,
      organizationId: currentChat.organizationId,
      workspaceId: resolvedWorkspaceId,
    })

    const stream = yield* dependencies.runLifecycleTransactionEffect(
      ({ auditService, repository }) =>
        Effect.gen(function* () {
          const chat = yield* getChatRecordEffect(repository, {
            chatId: input.chatId,
            organizationId: normalizedContext.organizationId,
          })
          yield* ensureChatInContextEffect(normalizedContext, chat)
          yield* ensureChatActiveEffect(chat, "start stream on")

          const workspaceId = yield* resolveWorkspaceIdEffect(
            normalizedContext,
            input.workspaceId,
            chat
          )
          const record = yield* repository.startChatStreamEffect({
            agentRunId,
            aiGenerationId,
            chatId: chat.id,
            createdAt: startedAt,
            id: streamId,
            organizationId: chat.organizationId,
            startedAt,
            updatedAt: startedAt,
            workspaceId,
          })

          yield* recordChatStreamAuditEffect(auditService, {
            action: "started",
            actor: normalizedContext.actor,
            context: normalizedContext.auditContext,
            stream: record,
          })

          return record
        })
    )

    return stream
  })

  const completeChatStreamEffect = Effect.fn("chat.service.completeStream")(function* (
    context: ChatOrganizationContext,
    input: CompleteChatStreamInput
  ) {
    const normalizedContext = yield* normalizeContextEffect(context)
    yield* requireChatActionAccessEffect({
      actionId: "chats.stream.complete",
      authorization: normalizedContext.authorization,
      organizationId: normalizedContext.organizationId,
      workspaceId: normalizedContext.workspaceId,
    })
    const streamId = yield* normalizeRequiredTextEffect("streamId", input.streamId)
    const completedAt = dependencies.now()

    const stream = yield* dependencies.runLifecycleTransactionEffect(
      ({ auditService, repository }) =>
        Effect.gen(function* () {
          const chat = yield* getChatRecordEffect(repository, {
            chatId: input.chatId,
            organizationId: normalizedContext.organizationId,
          })
          yield* ensureChatInContextEffect(normalizedContext, chat)
          yield* ensureChatActiveEffect(chat, "complete stream on")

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
          const record = yield* repository.completeChatStreamEffect({
            completedAt,
            chatId: chat.id,
            organizationId: chat.organizationId,
            responseMessageId: responseMessage.id,
            streamId,
          })

          if (!record) {
            return yield* failInvalidStreamTransitionEffect(repository, {
              chatId: input.chatId,
              organizationId: normalizedContext.organizationId,
              streamId,
              transition: "complete",
            })
          }

          yield* recordChatStreamAuditEffect(auditService, {
            action: "completed",
            actor: normalizedContext.actor,
            context: normalizedContext.auditContext,
            stream: record,
          })

          return record
        })
    )

    return stream
  })

  const failChatStreamEffect = Effect.fn("chat.service.failStream")(function* (
    context: ChatOrganizationContext,
    input: FailChatStreamInput
  ) {
    const normalizedContext = yield* normalizeContextEffect(context)
    yield* requireChatActionAccessEffect({
      actionId: "chats.stream.fail",
      authorization: normalizedContext.authorization,
      organizationId: normalizedContext.organizationId,
      workspaceId: normalizedContext.workspaceId,
    })
    const streamId = yield* normalizeRequiredTextEffect("streamId", input.streamId)
    const errorCode = yield* normalizeOptionalTextEffect("errorCode", input.errorCode)
    const errorMessage = yield* normalizeRequiredTextEffect("errorMessage", input.errorMessage)
    const failedAt = dependencies.now()

    const stream = yield* dependencies.runLifecycleTransactionEffect(
      ({ auditService, repository }) =>
        Effect.gen(function* () {
          const chat = yield* getChatRecordEffect(repository, {
            chatId: input.chatId,
            organizationId: normalizedContext.organizationId,
          })
          yield* ensureChatInContextEffect(normalizedContext, chat)

          const record = yield* repository.failChatStreamEffect({
            chatId: chat.id,
            errorCode,
            errorMessage,
            failedAt,
            organizationId: chat.organizationId,
            streamId,
          })

          if (!record) {
            return yield* failInvalidStreamTransitionEffect(repository, {
              chatId: input.chatId,
              organizationId: normalizedContext.organizationId,
              streamId,
              transition: "fail",
            })
          }

          yield* recordChatStreamAuditEffect(auditService, {
            action: "failed",
            actor: normalizedContext.actor,
            context: normalizedContext.auditContext,
            stream: record,
          })

          return record
        })
    )

    return stream
  })

  const cancelChatStreamEffect = Effect.fn("chat.service.cancelStream")(function* (
    context: ChatOrganizationContext,
    input: CancelChatStreamInput
  ) {
    const normalizedContext = yield* normalizeContextEffect(context)
    yield* requireChatActionAccessEffect({
      actionId: "chats.stream.cancel",
      authorization: normalizedContext.authorization,
      organizationId: normalizedContext.organizationId,
      workspaceId: normalizedContext.workspaceId,
    })
    const streamId = yield* normalizeRequiredTextEffect("streamId", input.streamId)
    const canceledAt = dependencies.now()

    const stream = yield* dependencies.runLifecycleTransactionEffect(
      ({ auditService, repository }) =>
        Effect.gen(function* () {
          const chat = yield* getChatRecordEffect(repository, {
            chatId: input.chatId,
            organizationId: normalizedContext.organizationId,
          })
          yield* ensureChatInContextEffect(normalizedContext, chat)

          const record = yield* repository.cancelChatStreamEffect({
            canceledAt,
            chatId: chat.id,
            organizationId: chat.organizationId,
            streamId,
          })

          if (!record) {
            return yield* failInvalidStreamTransitionEffect(repository, {
              chatId: input.chatId,
              organizationId: normalizedContext.organizationId,
              streamId,
              transition: "cancel",
            })
          }

          yield* recordChatStreamAuditEffect(auditService, {
            action: "canceled",
            actor: normalizedContext.actor,
            context: normalizedContext.auditContext,
            stream: record,
          })

          return record
        })
    )

    return stream
  })

  return {
    cancelChatStreamEffect,
    completeChatStreamEffect,
    failChatStreamEffect,
    startChatStreamEffect,
  }
}
