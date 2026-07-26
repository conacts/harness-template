import { Effect } from "effect"

import { requireChatActionAccessEffect } from "../access.js"
import { recordMessagePostedAuditEffect } from "../audit/index.js"
import {
  ensureChatActiveEffect,
  ensureChatInContextEffect,
  getChatRecordEffect,
  normalizeContextEffect,
  normalizeMessagePartsEffect,
  normalizeMetadataEffect,
  normalizeOptionalTextEffect,
  normalizeRequiredTextEffect,
  resolveWorkspaceIdEffect,
  validateMessageExecutionReferencesEffect,
  validateMessageRoleSourceEffect,
} from "./context.js"
import type { ChatServiceDependencies } from "./dependencies.js"
import type { ChatOrganizationContext, ChatService, PostChatMessageInput } from "./types.js"

export function createMessageOperations(
  dependencies: ChatServiceDependencies
): Pick<ChatService, "postChatMessageEffect"> {
  const postChatMessageEffect = Effect.fn("chat.service.postMessage")(function* (
    context: ChatOrganizationContext,
    input: PostChatMessageInput
  ) {
    const normalizedContext = yield* normalizeContextEffect(context)
    yield* requireChatActionAccessEffect({
      actionId: "chats.message.post",
      authorization: normalizedContext.authorization,
      organizationId: normalizedContext.organizationId,
      workspaceId: normalizedContext.workspaceId,
    })
    yield* validateMessageRoleSourceEffect({
      role: input.role,
      source: input.source,
    })
    const aiGenerationId = yield* normalizeOptionalTextEffect(
      "aiGenerationId",
      input.aiGenerationId
    )
    const agentRunId = yield* normalizeOptionalTextEffect("agentRunId", input.agentRunId)

    yield* validateMessageExecutionReferencesEffect({
      agentRunId,
      aiGenerationId,
      source: input.source,
    })

    const createdAt = dependencies.now()
    const messageId = yield* normalizeRequiredTextEffect(
      "messageId",
      dependencies.createMessageId()
    )
    const metadata = yield* normalizeMetadataEffect(input.metadata)
    const parts = yield* normalizeMessagePartsEffect(input.parts)

    const resolvedRepository = yield* dependencies.resolveRepositoryEffect()
    const currentChat = yield* getChatRecordEffect(resolvedRepository, {
      chatId: input.chatId,
      organizationId: normalizedContext.organizationId,
    })
    yield* ensureChatInContextEffect(normalizedContext, currentChat)
    yield* ensureChatActiveEffect(currentChat, "post message to")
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

    const message = yield* dependencies.runLifecycleTransactionEffect(
      ({ auditService, repository }) =>
        Effect.gen(function* () {
          const chat = yield* getChatRecordEffect(repository, {
            chatId: input.chatId,
            organizationId: normalizedContext.organizationId,
          })
          yield* ensureChatInContextEffect(normalizedContext, chat)
          yield* ensureChatActiveEffect(chat, "post message to")

          const workspaceId = yield* resolveWorkspaceIdEffect(
            normalizedContext,
            input.workspaceId,
            chat
          )
          const record = yield* repository.postChatMessageEffect({
            agentRunId,
            aiGenerationId,
            chatId: chat.id,
            createdAt,
            createdByActor: normalizedContext.actor,
            id: messageId,
            metadata,
            organizationId: chat.organizationId,
            parts,
            role: input.role,
            source: input.source,
            workspaceId,
          })

          yield* recordMessagePostedAuditEffect(auditService, {
            actor: normalizedContext.actor,
            context: normalizedContext.auditContext,
            message: record,
          })

          return record
        })
    )

    return message
  })

  return {
    postChatMessageEffect,
  }
}
