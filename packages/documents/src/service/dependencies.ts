import { createAuditService } from "@repo/audit"
import {
  createStorageService,
  type StorageProviderError,
  type StorageService,
} from "@repo/storage/core"
import { Effect } from "effect"

import { DocumentsRepositoryError } from "../errors.js"
import { createDefaultDocumentsRepositoryEffect, type DocumentsRepository } from "../repository.js"
import {
  createDocumentChunkId,
  createDocumentId,
  createDocumentParseRunId,
  createDocumentSourceSpanId,
  createDocumentVersionId,
} from "./ids.js"
import {
  createDocumentsLifecycleTransactionRunner,
  type RunDocumentsLifecycleTransactionEffect,
} from "./transactions/index.js"
import type { CreateDocumentsServiceOptions, DocumentsHealth, DocumentsService } from "./types.js"

export const defaultDocumentListLimit = 100
export const maxDocumentListLimit = 500
export const defaultChunkListLimit = 100
export const maxChunkListLimit = 1000

export type DocumentsServiceDependencies = {
  readonly createChunkId: () => string
  readonly createDocumentId: () => string
  readonly createParseRunId: () => string
  readonly createSourceSpanId: () => string
  readonly createVersionId: () => string
  readonly now: () => Date
  readonly packageName: string
  readonly resolveRepositoryEffect: () => Effect.Effect<
    DocumentsRepository,
    DocumentsRepositoryError
  >
  readonly runLifecycleTransactionEffect: RunDocumentsLifecycleTransactionEffect
  readonly storageService: StorageService<unknown>
}

export function createDocumentsServiceDependencies<ProviderError = StorageProviderError>(
  options: CreateDocumentsServiceOptions<ProviderError> = {}
): DocumentsServiceDependencies {
  validateDocumentsPersistenceOptions(options)

  const persistenceMode = options.persistenceMode ?? "database"
  const getRepository = persistenceMode === "database" ? undefined : options.getRepository
  const resolveRepositoryEffect = Effect.fn("documents.service.resolveRepository")(function* () {
    if (!getRepository) {
      return yield* createDefaultDocumentsRepositoryEffect()
    }

    return yield* Effect.tryPromise({
      try: () => Promise.resolve(getRepository()),
      catch: (cause) =>
        new DocumentsRepositoryError({
          cause,
          operation: "resolveDocumentsRepository",
        }),
    })
  })
  const runLifecycleTransactionEffect =
    options.persistenceMode === "custom-transaction"
      ? createDocumentsLifecycleTransactionRunner({
          mode: options.persistenceMode,
          runLifecycleTransactionEffect: options.runLifecycleTransactionEffect,
        })
      : options.persistenceMode === "direct"
        ? createDocumentsLifecycleTransactionRunner({
            auditService: options.audit ?? createAuditService(),
            mode: options.persistenceMode,
            resolveRepositoryEffect,
          })
        : createDocumentsLifecycleTransactionRunner({
            mode: "database",
          })

  return {
    createChunkId: options.createChunkId ?? createDocumentChunkId,
    createDocumentId: options.createDocumentId ?? createDocumentId,
    createParseRunId: options.createParseRunId ?? createDocumentParseRunId,
    createSourceSpanId: options.createSourceSpanId ?? createDocumentSourceSpanId,
    createVersionId: options.createVersionId ?? createDocumentVersionId,
    now: options.now ?? (() => new Date()),
    packageName: options.packageName ?? "@repo/documents",
    resolveRepositoryEffect,
    runLifecycleTransactionEffect,
    storageService: options.storage ?? createStorageService(),
  }
}

type DocumentsPersistenceOptionsValidationInput = {
  readonly audit?: unknown
  readonly getRepository?: unknown
  readonly persistenceMode?: unknown
  readonly runLifecycleTransactionEffect?: unknown
}

function validateDocumentsPersistenceOptions(
  options: DocumentsPersistenceOptionsValidationInput
): void {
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
          "Documents database persistence does not accept audit, repository, or lifecycle transaction runner overrides. Select direct or custom-transaction persistence explicitly."
        )
      }
      return
    case "direct":
      if (options.runLifecycleTransactionEffect !== undefined) {
        throw new TypeError(
          "Documents direct persistence does not accept a lifecycle transaction runner. Select custom-transaction persistence explicitly."
        )
      }
      return
    case "custom-transaction":
      if (options.audit !== undefined) {
        throw new TypeError(
          "Documents custom-transaction persistence does not accept an audit override. The lifecycle transaction runner must provide its transaction-scoped audit service."
        )
      }
      if (typeof options.runLifecycleTransactionEffect !== "function") {
        throw new TypeError(
          "Documents custom-transaction persistence requires runLifecycleTransactionEffect."
        )
      }
      if (typeof options.getRepository !== "function") {
        throw new TypeError(
          "Documents custom-transaction persistence requires getRepository so root reads use the same repository as lifecycle writes."
        )
      }
      return
    default:
      throw new TypeError(`Unsupported Documents persistence mode: ${String(persistenceMode)}.`)
  }
}

export function createCheckHealthEffect(
  dependencies: DocumentsServiceDependencies
): DocumentsService["checkHealthEffect"] {
  return Effect.fn("documents.service.checkHealth")(() =>
    Effect.succeed({
      ok: true,
      packageName: dependencies.packageName,
    } satisfies DocumentsHealth)
  )
}
