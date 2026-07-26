import { createAuditService } from "@repo/audit"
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
  validateChatPersistenceOptions(options)

  const persistenceMode = options.persistenceMode ?? "database"
  const getRepository = persistenceMode === "database" ? undefined : options.getRepository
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
  const runLifecycleTransactionEffect = (() => {
    switch (options.persistenceMode) {
      case undefined:
      case "database":
        return createChatLifecycleTransactionRunner({
          mode: "database",
        })
      case "direct":
        return createChatLifecycleTransactionRunner({
          auditService: options.audit ?? createAuditService(),
          mode: "direct",
          resolveRepositoryEffect,
        })
      case "custom-transaction":
        return createChatLifecycleTransactionRunner({
          mode: "custom-transaction",
          runLifecycleTransactionEffect: options.runLifecycleTransactionEffect,
        })
    }
  })()

  return {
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
    runLifecycleTransactionEffect,
  }
}

type ChatPersistenceOptionsValidationInput = {
  readonly audit?: unknown
  readonly getRepository?: unknown
  readonly persistenceMode?: unknown
  readonly runLifecycleTransactionEffect?: unknown
}

function validateChatPersistenceOptions(options: ChatPersistenceOptionsValidationInput): void {
  const persistenceMode = options.persistenceMode

  switch (persistenceMode) {
    case undefined:
    case "database":
      if (
        options.audit !== undefined ||
        options.getRepository !== undefined ||
        options.runLifecycleTransactionEffect !== undefined
      ) {
        throw new TypeError(
          "Chat database persistence does not accept audit, repository, or lifecycle transaction runner overrides. Select direct or custom-transaction persistence explicitly."
        )
      }
      return
    case "direct":
      if (options.runLifecycleTransactionEffect !== undefined) {
        throw new TypeError(
          "Chat direct persistence does not accept a lifecycle transaction runner. Select custom-transaction persistence explicitly."
        )
      }
      if (options.getRepository !== undefined && typeof options.getRepository !== "function") {
        throw new TypeError(
          "Chat direct persistence getRepository must be a repository resolver function."
        )
      }
      return
    case "custom-transaction":
      if (options.audit !== undefined) {
        throw new TypeError(
          "Chat custom-transaction persistence does not accept an audit override. The lifecycle transaction runner must provide its transaction-scoped audit service."
        )
      }
      if (typeof options.runLifecycleTransactionEffect !== "function") {
        throw new TypeError(
          "Chat custom-transaction persistence requires runLifecycleTransactionEffect."
        )
      }
      if (typeof options.getRepository !== "function") {
        throw new TypeError(
          "Chat custom-transaction persistence requires getRepository for root reads and unaudited attachment persistence outside lifecycle transactions."
        )
      }
      return
    default:
      throw new TypeError(`Unsupported Chat persistence mode: ${String(persistenceMode)}.`)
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
