import { Effect } from "effect"

import {
  recordDocumentParseCompletedAuditEffect,
  recordDocumentParseFailedAuditEffect,
  recordDocumentParseStartedAuditEffect,
} from "../audit/index.js"
import { DocumentsNotFoundError } from "../errors.js"
import type {
  CreateDocumentChunkRecordInput,
  CreateDocumentSourceSpanRecordInput,
  DocumentChunkRecord,
  DocumentSourceSpanRecord,
} from "../repository.js"
import type { DocumentsServiceDependencies } from "./dependencies.js"
import { getDocumentParseRunRecordEffect, getDocumentVersionRecordEffect } from "./lookups.js"
import { assertParseRunCanTransitionEffect } from "./state.js"
import type {
  CompleteParseRunInput,
  CompleteParseRunResult,
  DocumentsService,
  FailParseRunInput,
  ListDocumentChunksInput,
  StartParseRunInput,
} from "./types.js"
import {
  normalizeCompleteParseRunChunksEffect,
  normalizeListDocumentChunksInputEffect,
  normalizeRequiredTextEffect,
} from "./validation.js"

export function createParseRunOperations(
  dependencies: DocumentsServiceDependencies
): Pick<
  DocumentsService,
  | "completeParseRunEffect"
  | "failParseRunEffect"
  | "listDocumentChunksEffect"
  | "startParseRunEffect"
> {
  const startParseRunEffect = Effect.fn("documents.service.startParseRun")(function* (
    input: StartParseRunInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const documentVersionId = yield* normalizeRequiredTextEffect(
      "documentVersionId",
      input.documentVersionId
    )
    const parserType = yield* normalizeRequiredTextEffect("parserType", input.parserType)
    const version = yield* getDocumentVersionRecordEffect(repository, {
      documentVersionId,
      organizationId,
    })
    const createdAt = dependencies.now()
    const parseRun = yield* repository.createDocumentParseRunEffect({
      chunkCount: 0,
      createdAt,
      documentId: version.documentId,
      documentVersionId: version.id,
      id: yield* normalizeRequiredTextEffect("id", dependencies.createParseRunId()),
      organizationId,
      parserType,
      startedAt: createdAt,
      status: "running",
      updatedAt: createdAt,
    })

    yield* recordDocumentParseStartedAuditEffect(dependencies.auditService, {
      actor: input.actor,
      context: input.context,
      parseRun,
    })

    return parseRun
  })

  const completeParseRunEffect = Effect.fn("documents.service.completeParseRun")(function* (
    input: CompleteParseRunInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const parseRunId = yield* normalizeRequiredTextEffect("parseRunId", input.parseRunId)
    const chunks = yield* normalizeCompleteParseRunChunksEffect(input.chunks)
    const parseRun = yield* getDocumentParseRunRecordEffect(repository, {
      organizationId,
      parseRunId,
    })

    yield* assertParseRunCanTransitionEffect(parseRun, "completeParseRun")

    const chunkRecords: DocumentChunkRecord[] = []
    const sourceSpanRecords: DocumentSourceSpanRecord[] = []

    for (const chunk of chunks) {
      const record = yield* repository.createDocumentChunkEffect({
        contentHash: chunk.contentHash,
        contentText: chunk.contentText,
        createdAt: dependencies.now(),
        documentId: parseRun.documentId,
        documentParseRunId: parseRun.id,
        documentVersionId: parseRun.documentVersionId,
        chunkIndex: chunk.index,
        id: yield* normalizeRequiredTextEffect("id", dependencies.createChunkId()),
        organizationId,
        tokenCount: chunk.tokenCount,
      } satisfies CreateDocumentChunkRecordInput)

      chunkRecords.push(record)

      for (const sourceSpan of chunk.sourceSpans) {
        const sourceSpanRecord = yield* repository.createDocumentSourceSpanEffect({
          documentChunkId: record.id,
          documentId: parseRun.documentId,
          documentVersionId: parseRun.documentVersionId,
          endOffset: sourceSpan.endOffset,
          id: yield* normalizeRequiredTextEffect("id", dependencies.createSourceSpanId()),
          organizationId,
          pageNumber: sourceSpan.pageNumber,
          spanKind: sourceSpan.spanKind,
          startOffset: sourceSpan.startOffset,
        } satisfies CreateDocumentSourceSpanRecordInput)

        sourceSpanRecords.push(sourceSpanRecord)
      }
    }

    const completedAt = dependencies.now()
    const completed = yield* repository.updateDocumentParseRunEffect({
      organizationId,
      parseRunId,
      values: {
        chunkCount: chunkRecords.length,
        completedAt,
        errorMessage: null,
        failedAt: null,
        status: "completed",
        updatedAt: completedAt,
      },
    })

    if (!completed) {
      return yield* Effect.fail(
        new DocumentsNotFoundError({
          resourceId: parseRunId,
          resourceType: "document_parse_run",
        })
      )
    }

    yield* recordDocumentParseCompletedAuditEffect(dependencies.auditService, {
      actor: input.actor,
      context: input.context,
      parseRun: completed,
      sourceSpanCount: sourceSpanRecords.length,
    })

    return {
      chunks: chunkRecords,
      parseRun: completed,
      sourceSpans: sourceSpanRecords,
    } satisfies CompleteParseRunResult
  })

  const failParseRunEffect = Effect.fn("documents.service.failParseRun")(function* (
    input: FailParseRunInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const parseRunId = yield* normalizeRequiredTextEffect("parseRunId", input.parseRunId)
    const errorMessage = yield* normalizeRequiredTextEffect("errorMessage", input.errorMessage)
    const parseRun = yield* getDocumentParseRunRecordEffect(repository, {
      organizationId,
      parseRunId,
    })

    yield* assertParseRunCanTransitionEffect(parseRun, "failParseRun")

    const failedAt = dependencies.now()
    const failed = yield* repository.updateDocumentParseRunEffect({
      organizationId,
      parseRunId,
      values: {
        errorMessage,
        failedAt,
        status: "failed",
        updatedAt: failedAt,
      },
    })

    if (!failed) {
      return yield* Effect.fail(
        new DocumentsNotFoundError({
          resourceId: parseRunId,
          resourceType: "document_parse_run",
        })
      )
    }

    yield* recordDocumentParseFailedAuditEffect(dependencies.auditService, {
      actor: input.actor,
      context: input.context,
      parseRun: failed,
    })

    return failed
  })

  const listDocumentChunksEffect = Effect.fn("documents.service.listChunks")(function* (
    input: ListDocumentChunksInput
  ) {
    const repository = yield* dependencies.resolveRepositoryEffect()
    const normalized = yield* normalizeListDocumentChunksInputEffect(input)

    return yield* repository.listDocumentChunksEffect(normalized)
  })

  return {
    completeParseRunEffect,
    failParseRunEffect,
    listDocumentChunksEffect,
    startParseRunEffect,
  }
}
