import { createAuditService, type AuditService } from "@repo/audit"
import { createStorageService, type StorageService } from "@repo/storage"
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
import type { CreateDocumentsServiceOptions, DocumentsHealth, DocumentsService } from "./types.js"

export const defaultDocumentListLimit = 100
export const maxDocumentListLimit = 500
export const defaultChunkListLimit = 100
export const maxChunkListLimit = 1000

export type DocumentsServiceDependencies = {
  readonly auditService: AuditService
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
  readonly storageService: StorageService
}

export function createDocumentsServiceDependencies(
  options: CreateDocumentsServiceOptions = {}
): DocumentsServiceDependencies {
  const getRepository = options.getRepository

  return {
    auditService: options.audit ?? createAuditService(),
    createChunkId: options.createChunkId ?? createDocumentChunkId,
    createDocumentId: options.createDocumentId ?? createDocumentId,
    createParseRunId: options.createParseRunId ?? createDocumentParseRunId,
    createSourceSpanId: options.createSourceSpanId ?? createDocumentSourceSpanId,
    createVersionId: options.createVersionId ?? createDocumentVersionId,
    now: options.now ?? (() => new Date()),
    packageName: options.packageName ?? "@repo/documents",
    resolveRepositoryEffect: Effect.fn("documents.service.resolveRepository")(function* () {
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
    }),
    storageService: options.storage ?? createStorageService(),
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
