import { Effect } from "effect"

import { recordParticipantAddedAuditEffect } from "../audit/index.js"
import {
  ensureConversationActiveEffect,
  ensureConversationInContextEffect,
  getConversationRecordEffect,
  normalizeContextEffect,
  normalizeOptionalTextEffect,
  normalizeRequiredTextEffect,
  resolveWorkspaceIdEffect,
  validateParticipantIdentityEffect,
} from "./context.js"
import type { ChatServiceDependencies } from "./dependencies.js"
import type { AddChatParticipantInput, ChatOrganizationContext, ChatService } from "./types.js"

export function createParticipantOperations(
  dependencies: ChatServiceDependencies
): Pick<ChatService, "addConversationParticipantEffect"> {
  const addConversationParticipantEffect = Effect.fn("chat.service.addParticipant")(function* (
    context: ChatOrganizationContext,
    input: AddChatParticipantInput
  ) {
    const normalizedContext = yield* normalizeContextEffect(context)
    const repository = yield* dependencies.resolveRepositoryEffect()
    const conversation = yield* getConversationRecordEffect(repository, {
      conversationId: input.conversationId,
      organizationId: normalizedContext.organizationId,
    })
    yield* ensureConversationInContextEffect(normalizedContext, conversation)
    yield* ensureConversationActiveEffect(conversation, "add participant to")
    const joinedAt = dependencies.now()
    const agentProfileId = yield* normalizeOptionalTextEffect(
      "agentProfileId",
      input.agentProfileId
    )
    const userId = yield* normalizeOptionalTextEffect("userId", input.userId)

    yield* validateParticipantIdentityEffect({
      agentProfileId,
      participantType: input.participantType,
      userId,
    })

    const participant = yield* repository.addConversationParticipantEffect({
      agentProfileId,
      conversationId: conversation.id,
      displayName: yield* normalizeOptionalTextEffect("displayName", input.displayName),
      id: yield* normalizeRequiredTextEffect("participantId", dependencies.createParticipantId()),
      joinedAt,
      leftAt: null,
      organizationId: conversation.organizationId,
      participantType: input.participantType,
      userId,
      workspaceId: yield* resolveWorkspaceIdEffect(
        normalizedContext,
        input.workspaceId,
        conversation
      ),
    })

    yield* recordParticipantAddedAuditEffect(dependencies.auditService, {
      actor: normalizedContext.actor,
      context: normalizedContext.auditContext,
      participant,
    })

    return participant
  })

  return {
    addConversationParticipantEffect,
  }
}
