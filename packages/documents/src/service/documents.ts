import { Effect } from "effect"

import { recordDocumentCreatedAuditEffect } from "../audit/index.js"
import { DocumentsInputError, DocumentsNotFoundError } from "../errors.js"
import type { DocumentChunkRecord, DocumentSourceSpanRecord } from "../repository.js"
import {
  defaultDocumentListLimit,
  maxDocumentListLimit,
  type DocumentsServiceDependencies,
} from "./dependencies.js"
import { getDocumentRecordEffect } from "./lookups.js"
import type {
  CreateDocumentInput,
  DocumentsService,
  GetDocumentChunkInput,
  GetDocumentInput,
  GetDocumentSourceSpanInput,
  ListDocumentsInput,
  ValidateDocumentCitationSourceInput,
} from "./types.js"
import {
  normalizeCreateDocumentInputEffect,
  normalizeLimitEffect,
  normalizeOptionalTextEffect,
  normalizeRequiredTextEffect,
} from "./validation.js"
import { requireDocumentAccessEffect } from "./access.js"

export function createDocumentOperations(
  dependencies: DocumentsServiceDependencies
): Pick<
  DocumentsService,
  | "createDocumentEffect"
  | "getDocumentChunkEffect"
  | "getDocumentEffect"
  | "getDocumentSourceSpanEffect"
  | "listDocumentsEffect"
  | "validateDocumentCitationSourceEffect"
> {
  const createDocumentEffect = Effect.fn("documents.service.createDocument")(function* (
    input: CreateDocumentInput
  ) {
    yield* requireDocumentAccessEffect({
      actionId: "documents.create",
      authorization: input.authorization,
      organizationId: input.organizationId,
      resourceType: "document",
    })

    const recordInput = yield* normalizeCreateDocumentInputEffect({
      createDocumentId: dependencies.createDocumentId,
      input,
      now: dependencies.now,
    })

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const document = yield* repository.createDocumentEffect(recordInput)

        yield* recordDocumentCreatedAuditEffect(auditService, {
          actor: input.actor,
          context: input.context,
          document,
        })

        return document
      })
    )
  })

  const getDocumentEffect = Effect.fn("documents.service.getDocument")(function* (
    input: GetDocumentInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()

    return yield* getDocumentRecordEffect(repository, input)
  })

  const listDocumentsEffect = Effect.fn("documents.service.listDocuments")(function* (
    input: ListDocumentsInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const limit = yield* normalizeLimitEffect({
      defaultLimit: defaultDocumentListLimit,
      field: "limit",
      maxLimit: maxDocumentListLimit,
      value: input.limit,
    })

    return yield* repository.listDocumentsEffect({
      limit,
      organizationId,
    })
  })

  const getDocumentChunkEffect = Effect.fn("documents.service.getDocumentChunk")(function* (
    input: GetDocumentChunkInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const documentChunkId = yield* normalizeRequiredTextEffect(
      "documentChunkId",
      input.documentChunkId
    )
    const chunk = yield* repository.getDocumentChunkEffect({
      documentChunkId,
      organizationId,
    })

    if (!chunk) {
      return yield* Effect.fail(
        new DocumentsNotFoundError({
          resourceId: documentChunkId,
          resourceType: "document_chunk",
        })
      )
    }

    return chunk
  })

  const getDocumentSourceSpanEffect = Effect.fn("documents.service.getDocumentSourceSpan")(
    function* (input: GetDocumentSourceSpanInput) {
      const repository = yield* dependencies.resolveRepositoryEffect()
      const organizationId = yield* normalizeRequiredTextEffect(
        "organizationId",
        input.organizationId
      )
      const documentSourceSpanId = yield* normalizeRequiredTextEffect(
        "documentSourceSpanId",
        input.documentSourceSpanId
      )
      const sourceSpan = yield* repository.getDocumentSourceSpanEffect({
        documentSourceSpanId,
        organizationId,
      })

      if (!sourceSpan) {
        return yield* Effect.fail(
          new DocumentsNotFoundError({
            resourceId: documentSourceSpanId,
            resourceType: "document_source_span",
          })
        )
      }

      return sourceSpan
    }
  )

  const validateDocumentCitationSourceEffect = Effect.fn(
    "documents.service.validateCitationSource"
  )(function* (input: ValidateDocumentCitationSourceInput) {
    const repository = yield* dependencies.resolveRepositoryEffect()
    const document = yield* getDocumentRecordEffect(repository, {
      documentId: input.documentId,
      organizationId: input.organizationId,
    })
    const documentChunkId = yield* normalizeOptionalTextEffect(
      "documentChunkId",
      input.documentChunkId
    )
    const documentSourceSpanId = yield* normalizeOptionalTextEffect(
      "documentSourceSpanId",
      input.documentSourceSpanId
    )
    let chunk: DocumentChunkRecord | null = null
    let sourceSpan: DocumentSourceSpanRecord | null = null

    if (documentChunkId !== null && documentChunkId.length > 0) {
      chunk = yield* repository.getDocumentChunkEffect({
        documentChunkId,
        organizationId: document.organizationId,
      })

      if (!chunk || chunk.documentId !== document.id) {
        return yield* Effect.fail(
          new DocumentsNotFoundError({
            resourceId: documentChunkId,
            resourceType: "document_chunk",
          })
        )
      }
    } else if (documentSourceSpanId !== null && documentSourceSpanId.length > 0) {
      return yield* Effect.fail(
        new DocumentsInputError({
          field: "documentChunkId",
          message: "documentChunkId is required when documentSourceSpanId is provided.",
        })
      )
    }

    if (documentSourceSpanId !== null && documentSourceSpanId.length > 0) {
      sourceSpan = yield* repository.getDocumentSourceSpanEffect({
        documentSourceSpanId,
        organizationId: document.organizationId,
      })

      if (
        !sourceSpan ||
        sourceSpan.documentId !== document.id ||
        sourceSpan.documentChunkId !== documentChunkId
      ) {
        return yield* Effect.fail(
          new DocumentsNotFoundError({
            resourceId: documentSourceSpanId,
            resourceType: "document_source_span",
          })
        )
      }
    }

    return {
      chunk,
      document,
      sourceSpan,
    }
  })

  return {
    createDocumentEffect,
    getDocumentChunkEffect,
    getDocumentEffect,
    getDocumentSourceSpanEffect,
    listDocumentsEffect,
    validateDocumentCitationSourceEffect,
  }
}
