import { Effect } from "effect"

import { requireChatActionAccessEffect } from "../access.js"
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
    yield* requireChatActionAccessEffect({
      actionId: "chats.participant.add",
      authorization: normalizedContext.authorization,
      organizationId: normalizedContext.organizationId,
      workspaceId: normalizedContext.workspaceId,
    })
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

    const displayName = yield* normalizeOptionalTextEffect("displayName", input.displayName)
    const participantId = yield* normalizeRequiredTextEffect(
      "participantId",
      dependencies.createParticipantId()
    )

    const participant = yield* dependencies.runLifecycleTransactionEffect(
      ({ auditService, repository }) =>
        Effect.gen(function* () {
          const chat = yield* getChatRecordEffect(repository, {
            chatId: input.chatId,
            organizationId: normalizedContext.organizationId,
          })
          yield* ensureChatInContextEffect(normalizedContext, chat)
          yield* ensureChatActiveEffect(chat, "add participant to")

          const workspaceId = yield* resolveWorkspaceIdEffect(
            normalizedContext,
            input.workspaceId,
            chat
          )
          const record = yield* repository.addChatParticipantEffect({
            agentProfileId,
            chatId: chat.id,
            displayName,
            id: participantId,
            joinedAt,
            leftAt: null,
            organizationId: chat.organizationId,
            participantType: input.participantType,
            userId,
            workspaceId,
          })

          yield* recordParticipantAddedAuditEffect(auditService, {
            actor: normalizedContext.actor,
            context: normalizedContext.auditContext,
            participant: record,
          })

          return record
        })
    )

    return participant
  })

  return {
    addChatParticipantEffect,
  }
}
