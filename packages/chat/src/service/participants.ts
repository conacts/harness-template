import { Effect } from "effect"

import { recordParticipantAddedAuditEffect } from "../audit/index.js"
import {
  ensureChatActiveEffect,
  ensureChatInContextEffect,
  getChatRecordEffect,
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
): Pick<ChatService, "addChatParticipantEffect"> {
  const addChatParticipantEffect = Effect.fn("chat.service.addParticipant")(function* (
    context: ChatOrganizationContext,
    input: AddChatParticipantInput
  ) {
    const normalizedContext = yield* normalizeContextEffect(context)
    const repository = yield* dependencies.resolveRepositoryEffect()
    const chat = yield* getChatRecordEffect(repository, {
      chatId: input.chatId,
      organizationId: normalizedContext.organizationId,
    })
    yield* ensureChatInContextEffect(normalizedContext, chat)
    yield* ensureChatActiveEffect(chat, "add participant to")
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

    const participant = yield* repository.addChatParticipantEffect({
      agentProfileId,
      chatId: chat.id,
      displayName: yield* normalizeOptionalTextEffect("displayName", input.displayName),
      id: yield* normalizeRequiredTextEffect("participantId", dependencies.createParticipantId()),
      joinedAt,
      leftAt: null,
      organizationId: chat.organizationId,
      participantType: input.participantType,
      userId,
      workspaceId: yield* resolveWorkspaceIdEffect(normalizedContext, input.workspaceId, chat),
    })

    yield* recordParticipantAddedAuditEffect(dependencies.auditService, {
      actor: normalizedContext.actor,
      context: normalizedContext.auditContext,
      participant,
    })

    return participant
  })

  return {
    addChatParticipantEffect,
  }
}
