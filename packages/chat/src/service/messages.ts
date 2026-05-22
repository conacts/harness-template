import { Effect } from "effect"

import { recordMessagePostedAuditEffect } from "../audit/index.js"
import {
  ensureConversationActiveEffect,
  ensureConversationInContextEffect,
  getConversationRecordEffect,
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
): Pick<ChatService, "postConversationMessageEffect"> {
  const postConversationMessageEffect = Effect.fn("chat.service.postMessage")(function* (
    context: ChatOrganizationContext,
    input: PostChatMessageInput
  ) {
    const normalizedContext = yield* normalizeContextEffect(context)
    const repository = yield* dependencies.resolveRepositoryEffect()
    const conversation = yield* getConversationRecordEffect(repository, {
      conversationId: input.conversationId,
      organizationId: normalizedContext.organizationId,
    })
    yield* ensureConversationInContextEffect(normalizedContext, conversation)
    yield* ensureConversationActiveEffect(conversation, "post message to")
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

    const message = yield* repository.postConversationMessageEffect({
      agentRunId,
      aiGenerationId,
      conversationId: conversation.id,
      createdAt: dependencies.now(),
      createdByActor: normalizedContext.actor,
      id: yield* normalizeRequiredTextEffect("messageId", dependencies.createMessageId()),
      metadata: yield* normalizeMetadataEffect(input.metadata),
      organizationId: conversation.organizationId,
      parts: yield* normalizeMessagePartsEffect(input.parts),
      role: input.role,
      source: input.source,
      workspaceId: yield* resolveWorkspaceIdEffect(
        normalizedContext,
        input.workspaceId,
        conversation
      ),
    })

    yield* recordMessagePostedAuditEffect(dependencies.auditService, {
      actor: normalizedContext.actor,
      context: normalizedContext.auditContext,
      message,
    })

    return message
  })

  return {
    postConversationMessageEffect,
  }
}
