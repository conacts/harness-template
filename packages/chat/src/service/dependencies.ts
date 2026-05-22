import { createAuditService, type AuditService } from "@repo/audit"
import { Effect } from "effect"

import {
  createConversationAttachmentId,
  createConversationCitationId,
  createConversationId,
  createConversationMessageId,
  createConversationParticipantId,
  createConversationStreamId,
} from "../chat.js"
import { ChatRepositoryError } from "../errors.js"
import { createDefaultChatRepositoryEffect, type ChatRepository } from "../repository/index.js"
import type { ChatHealth, ChatService, CreateChatServiceOptions } from "./types.js"

export type ChatServiceDependencies = {
  readonly auditService: AuditService
  readonly createAttachmentId: () => string
  readonly createCitationId: () => string
  readonly createConversationId: () => string
  readonly createMessageId: () => string
  readonly createParticipantId: () => string
  readonly createStreamId: () => string
  readonly now: () => Date
  readonly packageName: string
  readonly resolveRepositoryEffect: () => Effect.Effect<ChatRepository, ChatRepositoryError>
}

export function createChatServiceDependencies(
  options: CreateChatServiceOptions = {}
): ChatServiceDependencies {
  const getRepository = options.getRepository

  return {
    auditService: options.audit ?? createAuditService(),
    createAttachmentId: options.createAttachmentId ?? createConversationAttachmentId,
    createCitationId: options.createCitationId ?? createConversationCitationId,
    createConversationId: options.createConversationId ?? createConversationId,
    createMessageId: options.createMessageId ?? createConversationMessageId,
    createParticipantId: options.createParticipantId ?? createConversationParticipantId,
    createStreamId: options.createStreamId ?? createConversationStreamId,
    now: options.now ?? (() => new Date()),
    packageName: options.packageName ?? "@repo/chat",
    resolveRepositoryEffect: Effect.fn("chat.service.resolveRepository")(function* () {
      if (!getRepository) {
        return yield* createDefaultChatRepositoryEffect()
      }

      return yield* Effect.tryPromise({
        try: () => Promise.resolve(getRepository()),
        catch: (cause) =>
          new ChatRepositoryError({
            cause,
            operation: "resolveChatRepository",
          }),
      })
    }),
  }
}

export function createCheckHealthEffect(
  dependencies: ChatServiceDependencies
): ChatService["checkHealthEffect"] {
  return Effect.fn("chat.service.checkHealth")(() =>
    Effect.succeed({
      ok: true,
      packageName: dependencies.packageName,
    } satisfies ChatHealth)
  )
}
