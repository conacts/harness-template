import { createAuditService, type AuditService } from "@repo/audit"
import { Effect } from "effect"

import {
  createChatAttachmentId,
  createChatCitationId,
  createChatId,
  createChatMessageId,
  createChatParticipantId,
  createChatStreamId,
} from "../chat.js"
import { ChatRepositoryError } from "../errors.js"
import { createDefaultChatRepositoryEffect, type ChatRepository } from "../repository/index.js"
import {
  createOwnerPackageChatLinkedResourceValidator,
  type ChatLinkedResourceValidator,
} from "./resource-validation.js"
import {
  createChatExecutionLinkValidator,
  type ChatExecutionLinkValidator,
} from "./execution-links.js"
import {
  createChatLifecycleTransactionRunner,
  type RunChatLifecycleTransactionEffect,
} from "./transactions/index.js"
import type { ChatHealth, ChatService, CreateChatServiceOptions } from "./types.js"

export type ChatServiceDependencies = {
  readonly auditService: AuditService
  readonly createAttachmentId: () => string
  readonly createCitationId: () => string
  readonly createChatId: () => string
  readonly createMessageId: () => string
  readonly createParticipantId: () => string
  readonly createStreamId: () => string
  readonly executionLinks: ChatExecutionLinkValidator
  readonly linkedResources: ChatLinkedResourceValidator
  readonly now: () => Date
  readonly packageName: string
  readonly resolveRepositoryEffect: () => Effect.Effect<ChatRepository, ChatRepositoryError>
  readonly runLifecycleTransactionEffect: RunChatLifecycleTransactionEffect
}

export function createChatServiceDependencies(
  options: CreateChatServiceOptions = {}
): ChatServiceDependencies {
  const getRepository = options.getRepository
  const auditService = options.audit ?? createAuditService()
  const resolveRepositoryEffect = Effect.fn("chat.service.resolveRepository")(function* () {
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
  })

  return {
    auditService,
    createAttachmentId: options.createAttachmentId ?? createChatAttachmentId,
    createCitationId: options.createCitationId ?? createChatCitationId,
    createChatId: options.createChatId ?? createChatId,
    createMessageId: options.createMessageId ?? createChatMessageId,
    createParticipantId: options.createParticipantId ?? createChatParticipantId,
    createStreamId: options.createStreamId ?? createChatStreamId,
    executionLinks: options.executionLinks ?? createChatExecutionLinkValidator(),
    linkedResources: options.linkedResources ?? createOwnerPackageChatLinkedResourceValidator(),
    now: options.now ?? (() => new Date()),
    packageName: options.packageName ?? "@repo/chat",
    resolveRepositoryEffect,
    runLifecycleTransactionEffect: createChatLifecycleTransactionRunner({
      auditService,
      resolveRepositoryEffect,
      useDefaultTransaction: !getRepository && !options.audit,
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
