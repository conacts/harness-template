import { Effect } from "effect"

import {
  recordDocumentParseCompletedAuditEffect,
  recordDocumentParseFailedAuditEffect,
  recordDocumentParseStartedAuditEffect,
} from "../audit/index.js"
import {
  DocumentsInputError,
  DocumentsNotFoundError,
  DocumentsParseRunStateError,
  type DocumentsServiceError,
} from "../errors.js"
import {
  createUploadedTextDocumentParserEffect,
  isSupportedUploadedTextContentType,
} from "../parsers/uploaded-text.js"
import type {
  CreateDocumentChunkRecordInput,
  CreateDocumentSourceSpanRecordInput,
  DocumentParseRunRecord,
  DocumentVersionRecord,
  DocumentChunkRecord,
  DocumentSourceSpanRecord,
  DocumentsRepository,
} from "../repository.js"
import type { DocumentsServiceDependencies } from "./dependencies.js"
import { getDocumentParseRunRecordEffect, getDocumentVersionRecordEffect } from "./lookups.js"
import { assertDocumentVersionAvailableEffect, assertParseRunCanTransitionEffect } from "./state.js"
import { readOrganizationStorageObjectTextEffect } from "./storage.js"
import type {
  CompleteParseRunInput,
  CompleteParseRunResult,
  DocumentsService,
  FailParseRunInput,
  ListDocumentChunksInput,
  ParseStorageBackedTextDocumentVersionInput,
  ParseUploadedTextDocumentVersionInput,
  StartParseRunInput,
  StorageBackedDocumentVersionSourceType,
} from "./types.js"
import {
  normalizeCompleteParseRunChunksEffect,
  normalizeListDocumentChunksInputEffect,
  normalizeRequiredTextEffect,
} from "./validation.js"
import { requireDocumentAccessEffect } from "./access.js"

export function createParseRunOperations(
  dependencies: DocumentsServiceDependencies
): Pick<
  DocumentsService,
  | "completeParseRunEffect"
  | "failParseRunEffect"
  | "listDocumentChunksEffect"
  | "parseStorageBackedTextDocumentVersionEffect"
  | "parseUploadedTextDocumentVersionEffect"
  | "startParseRunEffect"
> {
  const startParseRunEffect = Effect.fn("documents.service.startParseRun")(function* (
    input: StartParseRunInput
  ) {
    yield* requireDocumentAccessEffect({
      actionId: input.actionId ?? "documents.version.parse",
      authorization: input.authorization,
      organizationId: input.organizationId,
      resourceType: "document_version",
    })

    const resolvedRepository = yield* dependencies.resolveRepositoryEffect()
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const documentVersionId = yield* normalizeRequiredTextEffect(
      "documentVersionId",
      input.documentVersionId
    )
    const parserType = yield* normalizeRequiredTextEffect("parserType", input.parserType)
    const version = yield* getDocumentVersionRecordEffect(resolvedRepository, {
      documentVersionId,
      organizationId,
    })
    yield* assertDocumentVersionAvailableEffect(version, "startParseRun")
    const createdAt = dependencies.now()
    const parseRunId = yield* normalizeRequiredTextEffect("id", dependencies.createParseRunId())

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const parseRun = yield* repository.createDocumentParseRunEffect({
          chunkCount: 0,
          createdAt,
          documentId: version.documentId,
          documentVersionId: version.id,
          id: parseRunId,
          organizationId,
          parserType,
          startedAt: createdAt,
          status: "running",
          updatedAt: createdAt,
        })

        yield* recordDocumentParseStartedAuditEffect(auditService, {
          actor: input.actor,
          context: input.context,
          parseRun,
        })

        return parseRun
      })
    )
  })

  const failParseRunEffect = Effect.fn("documents.service.failParseRun")(function* (
    input: FailParseRunInput
  ) {
    yield* requireDocumentAccessEffect({
      actionId: input.actionId ?? "documents.version.parse",
      authorization: input.authorization,
      organizationId: input.organizationId,
      resourceType: "document_version",
    })

    const resolvedRepository = yield* dependencies.resolveRepositoryEffect()
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const parseRunId = yield* normalizeRequiredTextEffect("parseRunId", input.parseRunId)
    const errorMessage = yield* normalizeRequiredTextEffect("errorMessage", input.errorMessage)
    const parseRun = yield* getDocumentParseRunRecordEffect(resolvedRepository, {
      organizationId,
      parseRunId,
    })

    yield* assertParseRunCanTransitionEffect(parseRun, "failParseRun")

    const failedAt = dependencies.now()

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const failed = yield* repository.updateDocumentParseRunEffect({
          expectedStatus: "running",
          organizationId,
          parseRunId,
          values: {
            errorMessage,
            failedAt,
            status: "failed",
            updatedAt: failedAt,
          },
        })
        const terminalParseRun = yield* requireGuardedParseRunUpdateEffect(repository, {
          organizationId,
          parseRun: failed,
          parseRunId,
          transition: "failParseRun",
        })

        yield* recordDocumentParseFailedAuditEffect(auditService, {
          actor: input.actor,
          context: input.context,
          parseRun: terminalParseRun,
        })

        return terminalParseRun
      })
    )
  })

  const completeParseRunEffect = Effect.fn("documents.service.completeParseRun")(function* (
    input: CompleteParseRunInput
  ) {
    yield* requireDocumentAccessEffect({
      actionId: input.actionId ?? "documents.version.parse",
      authorization: input.authorization,
      organizationId: input.organizationId,
      resourceType: "document_version",
    })

    const resolvedRepository = yield* dependencies.resolveRepositoryEffect()
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const parseRunId = yield* normalizeRequiredTextEffect("parseRunId", input.parseRunId)
    const chunks = yield* normalizeCompleteParseRunChunksEffect(input.chunks)
    const parseRun = yield* getDocumentParseRunRecordEffect(resolvedRepository, {
      organizationId,
      parseRunId,
    })

    yield* assertParseRunCanTransitionEffect(parseRun, "completeParseRun")

    return yield* dependencies.runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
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
          expectedStatus: "running",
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
        const terminalParseRun = yield* requireGuardedParseRunUpdateEffect(repository, {
          organizationId,
          parseRun: completed,
          parseRunId,
          transition: "completeParseRun",
        })

        yield* recordDocumentParseCompletedAuditEffect(auditService, {
          actor: input.actor,
          context: input.context,
          parseRun: terminalParseRun,
          sourceSpanCount: sourceSpanRecords.length,
        })

        return {
          chunks: chunkRecords,
          parseRun: terminalParseRun,
          sourceSpans: sourceSpanRecords,
        } satisfies CompleteParseRunResult
      })
    )
  })

  const parseUploadedTextDocumentVersionEffect = Effect.fn(
    "documents.service.parseUploadedTextVersion"
  )(function* (input: ParseUploadedTextDocumentVersionInput) {
    return yield* parseStorageBackedTextDocumentVersionWithActionEffect(input, {
      actionId: input.actionId ?? "documents.version.upload.text.parse",
      invalidSourceMessage: "Uploaded text parsing requires an upload-backed document version.",
      operation: "parseUploadedTextDocumentVersion",
      sourceTypes: ["upload"],
    })
  })

  const parseStorageBackedTextDocumentVersionEffect = Effect.fn(
    "documents.service.parseStorageBackedTextVersion"
  )(function* (input: ParseStorageBackedTextDocumentVersionInput) {
    return yield* parseStorageBackedTextDocumentVersionWithActionEffect(input, {
      actionId: input.actionId ?? "documents.version.storage.text.parse",
      invalidSourceMessage:
        "Storage-backed text parsing requires an upload- or connector-backed document version.",
      operation: "parseStorageBackedTextDocumentVersion",
      sourceTypes: ["connector", "upload"],
    })
  })

  const listDocumentChunksEffect = Effect.fn("documents.service.listChunks")(function* (
    input: ListDocumentChunksInput
  ) {
    yield* requireDocumentAccessEffect({
      actionId: "documents.chunks.list",
      authorization: input.authorization,
      organizationId: input.organizationId,
      resourceType: "document_chunk",
    })

    const repository = yield* dependencies.resolveRepositoryEffect()
    const normalized = yield* normalizeListDocumentChunksInputEffect(input)

    return yield* repository.listDocumentChunksEffect(normalized)
  })

  function parseStorageBackedTextDocumentVersionWithActionEffect(
    input: ParseStorageBackedTextDocumentVersionInput | ParseUploadedTextDocumentVersionInput,
    options: {
      readonly actionId: NonNullable<StartParseRunInput["actionId"]>
      readonly invalidSourceMessage: string
      readonly operation: string
      readonly sourceTypes: readonly StorageBackedDocumentVersionSourceType[]
    }
  ) {
    return Effect.gen(function* () {
      const organizationId = yield* normalizeRequiredTextEffect(
        "organizationId",
        input.organizationId
      )
      yield* requireDocumentAccessEffect({
        actionId: options.actionId,
        authorization: input.authorization,
        organizationId,
        resourceType: "document_version",
      })

      const repository = yield* dependencies.resolveRepositoryEffect()
      const documentVersionId = yield* normalizeRequiredTextEffect(
        "documentVersionId",
        input.documentVersionId
      )
      const version = yield* getDocumentVersionRecordEffect(repository, {
        documentVersionId,
        organizationId,
      })
      const parser = yield* createUploadedTextDocumentParserEffect({
        contentType: version.contentType,
        maxChunkCharacters: input.maxChunkCharacters,
      })
      const storageObjectId = yield* getStorageBackedTextStorageObjectIdWithOptionsEffect(version, {
        invalidSourceMessage: options.invalidSourceMessage,
        sourceTypes: options.sourceTypes,
      })
      const parseRun = yield* startParseRunEffect({
        actor: input.actor,
        actionId: options.actionId,
        authorization: input.authorization,
        context: input.context,
        documentVersionId: version.id,
        organizationId,
        parserType: parser.parserType,
      })
      const parseResult = yield* Effect.gen(function* () {
        const source = yield* readOrganizationStorageObjectTextEffect(dependencies, {
          operation: options.operation,
          organizationId,
          storageObjectId,
        })

        return yield* parser.parseEffect({
          contentText: source.contentText,
        })
      }).pipe(
        Effect.catch((error: DocumentsServiceError) =>
          failParseRunEffect({
            actor: input.actor,
            actionId: options.actionId,
            authorization: input.authorization,
            context: input.context,
            errorMessage: error.message,
            organizationId,
            parseRunId: parseRun.id,
          }).pipe(Effect.flatMap(() => Effect.fail(error)))
        )
      )

      return yield* completeParseRunEffect({
        actor: input.actor,
        actionId: options.actionId,
        authorization: input.authorization,
        chunks: parseResult.chunks,
        context: input.context,
        organizationId,
        parseRunId: parseRun.id,
      })
    })
  }

  return {
    completeParseRunEffect,
    failParseRunEffect,
    listDocumentChunksEffect,
    parseStorageBackedTextDocumentVersionEffect,
    parseUploadedTextDocumentVersionEffect,
    startParseRunEffect,
  }
}

const getStorageBackedTextStorageObjectIdWithOptionsEffect = Effect.fn(
  "documents.service.getStorageBackedTextStorageObjectIdWithOptions"
)(function* (
  version: DocumentVersionRecord,
  options: {
    readonly invalidSourceMessage: string
    readonly sourceTypes: readonly StorageBackedDocumentVersionSourceType[]
  }
) {
  if (!isAllowedStorageBackedSourceType(version.sourceType, options.sourceTypes)) {
    return yield* Effect.fail(
      new DocumentsInputError({
        field: "sourceType",
        message: options.invalidSourceMessage,
      })
    )
  }

  if (!isSupportedUploadedTextContentType(version.contentType)) {
    return yield* Effect.fail(
      new DocumentsInputError({
        field: "contentType",
        message:
          "Storage-backed text parsing supports text/plain, Markdown, and CSV document versions only.",
      })
    )
  }

  if (version.storageObjectId === null || version.storageObjectId.length === 0) {
    return yield* Effect.fail(
      new DocumentsInputError({
        field: "storageObjectId",
        message: "Storage-backed text parsing requires a storage object id.",
      })
    )
  }

  return version.storageObjectId
})

function isAllowedStorageBackedSourceType(
  value: string,
  allowedTypes: readonly StorageBackedDocumentVersionSourceType[]
): value is StorageBackedDocumentVersionSourceType {
  return allowedTypes.some((sourceType) => sourceType === value)
}

const requireGuardedParseRunUpdateEffect = Effect.fn(
  "documents.service.requireGuardedParseRunUpdate"
)(function* (
  repository: DocumentsRepository,
  input: {
    readonly organizationId: string
    readonly parseRun: DocumentParseRunRecord | null
    readonly parseRunId: string
    readonly transition: string
  }
) {
  if (input.parseRun) {
    return input.parseRun
  }

  const current = yield* repository.getDocumentParseRunEffect({
    organizationId: input.organizationId,
    parseRunId: input.parseRunId,
  })

  if (!current) {
    return yield* Effect.fail(
      new DocumentsNotFoundError({
        resourceId: input.parseRunId,
        resourceType: "document_parse_run",
      })
    )
  }

  return yield* Effect.fail(
    new DocumentsParseRunStateError({
      parseRunId: current.id,
      status: current.status,
      transition: input.transition,
    })
  )
})
