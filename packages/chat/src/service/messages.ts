import { Effect } from "effect"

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
    const repository = yield* dependencies.resolveRepositoryEffect()
    const chat = yield* getChatRecordEffect(repository, {
      chatId: input.chatId,
      organizationId: normalizedContext.organizationId,
    })
    yield* ensureChatInContextEffect(normalizedContext, chat)
    yield* ensureChatActiveEffect(chat, "post message to")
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

    const message = yield* repository.postChatMessageEffect({
      agentRunId,
      aiGenerationId,
      chatId: chat.id,
      createdAt: dependencies.now(),
      createdByActor: normalizedContext.actor,
      id: yield* normalizeRequiredTextEffect("messageId", dependencies.createMessageId()),
      metadata: yield* normalizeMetadataEffect(input.metadata),
      organizationId: chat.organizationId,
      parts: yield* normalizeMessagePartsEffect(input.parts),
      role: input.role,
      source: input.source,
      workspaceId: yield* resolveWorkspaceIdEffect(normalizedContext, input.workspaceId, chat),
    })

    yield* recordMessagePostedAuditEffect(dependencies.auditService, {
      actor: normalizedContext.actor,
      context: normalizedContext.auditContext,
      message,
    })

    return message
  })

  return {
    postChatMessageEffect,
  }
}
