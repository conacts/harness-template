import { createHash } from "node:crypto"

import type { AuditActor } from "@repo/audit"
import type { ApiActorContext } from "@repo/auth"
import {
  createDocumentsService,
  createPlainTextDocumentParser,
  type DocumentChunkRecord,
  type DocumentParserFailure,
  type DocumentParseRunRecord,
  type DocumentRecord,
  type DocumentSourceSpanRecord,
  type DocumentVersionRecord,
  type DocumentsService,
} from "@repo/documents"
import { Effect } from "effect"

import {
  DocumentOrganizationForbiddenError,
  DocumentVersionContentMismatchError,
  type DocumentsApiServiceError,
} from "./errors.js"
import type {
  CreateDocumentRequest,
  CreateTextDocumentVersionRequest,
  DocumentChunkListQuery,
  DocumentChunkListResponse,
  DocumentChunkResponse,
  DocumentParseRunResponse,
  DocumentResponse,
  DocumentSourceSpanResponse,
  DocumentVersionResponse,
  ParseTextDocumentVersionRequest,
  ParseTextDocumentVersionResponse,
} from "./schemas.js"

export type DocumentsApiServiceEffect<T> = Effect.Effect<T, DocumentsApiServiceError>

export type DocumentsApiService = {
  readonly createDocumentEffect: (
    actor: ApiActorContext,
    input: CreateDocumentRequest
  ) => DocumentsApiServiceEffect<DocumentResponse>
  readonly createTextVersionEffect: (
    actor: ApiActorContext,
    input: {
      readonly documentId: string
      readonly values: CreateTextDocumentVersionRequest
    }
  ) => DocumentsApiServiceEffect<DocumentVersionResponse>
  readonly listChunksEffect: (
    actor: ApiActorContext,
    input: {
      readonly documentVersionId: string
      readonly query: DocumentChunkListQuery
    }
  ) => DocumentsApiServiceEffect<DocumentChunkListResponse>
  readonly parseTextVersionEffect: (
    actor: ApiActorContext,
    input: {
      readonly documentVersionId: string
      readonly values: ParseTextDocumentVersionRequest
    }
  ) => DocumentsApiServiceEffect<ParseTextDocumentVersionResponse>
}

export type CreateDocumentsApiServiceOptions = {
  readonly documents?: DocumentsService
}

const textContentType = "text/plain"

export function createDocumentsApiService(
  options: CreateDocumentsApiServiceOptions = {}
): DocumentsApiService {
  const documents = options.documents ?? createDocumentsService()

  return {
    createDocumentEffect: (actor, input) => createDocumentEffect(documents, actor, input),
    createTextVersionEffect: (actor, input) => createTextVersionEffect(documents, actor, input),
    listChunksEffect: (actor, input) => listChunksEffect(documents, actor, input),
    parseTextVersionEffect: (actor, input) => parseTextVersionEffect(documents, actor, input),
  }
}

const createDocumentEffect = Effect.fn("api.documents.service.createDocument")(function* (
  documents: DocumentsService,
  actor: ApiActorContext,
  input: CreateDocumentRequest
) {
  yield* assertOrganizationAccessEffect(actor, input.organizationId)

  const document = yield* documents.createDocumentEffect({
    actor: createAuditActor(actor),
    description: input.description,
    organizationId: input.organizationId,
    sourceType: "pasted_text",
    title: input.title,
  })

  return serializeDocument(document)
})

const createTextVersionEffect = Effect.fn("api.documents.service.createTextVersion")(function* (
  documents: DocumentsService,
  actor: ApiActorContext,
  input: {
    readonly documentId: string
    readonly values: CreateTextDocumentVersionRequest
  }
) {
  yield* assertOrganizationAccessEffect(actor, input.values.organizationId)

  const version = yield* documents.createDocumentVersionEffect({
    actor: createAuditActor(actor),
    byteSize: getTextByteSize(input.values.contentText),
    checksumSha256: createTextChecksum(input.values.contentText),
    contentType: textContentType,
    documentId: input.documentId,
    organizationId: input.values.organizationId,
    originalFilename: input.values.originalFilename,
    sourceType: "pasted_text",
  })

  return serializeDocumentVersion(version)
})

const parseTextVersionEffect = Effect.fn("api.documents.service.parseTextVersion")(function* (
  documents: DocumentsService,
  actor: ApiActorContext,
  input: {
    readonly documentVersionId: string
    readonly values: ParseTextDocumentVersionRequest
  }
) {
  yield* assertOrganizationAccessEffect(actor, input.values.organizationId)

  const version = yield* documents.getDocumentVersionEffect({
    documentVersionId: input.documentVersionId,
    organizationId: input.values.organizationId,
  })
  const checksumSha256 = createTextChecksum(input.values.contentText)

  if (version.checksumSha256 && version.checksumSha256 !== checksumSha256) {
    return yield* Effect.fail(
      new DocumentVersionContentMismatchError({
        documentVersionId: version.id,
      })
    )
  }

  const auditActor = createAuditActor(actor)
  const parser = createPlainTextDocumentParser({
    maxChunkCharacters: input.values.maxChunkCharacters,
  })
  const parseRun = yield* documents.startParseRunEffect({
    actor: auditActor,
    documentVersionId: input.documentVersionId,
    organizationId: input.values.organizationId,
    parserType: parser.parserType,
  })
  const parseResult = yield* parser
    .parseEffect({
      contentText: input.values.contentText,
    })
    .pipe(
      Effect.catch((error: DocumentParserFailure) =>
        documents
          .failParseRunEffect({
            actor: auditActor,
            errorMessage: error.message,
            organizationId: input.values.organizationId,
            parseRunId: parseRun.id,
          })
          .pipe(Effect.flatMap(() => Effect.fail(error)))
      )
    )
  const completed = yield* documents.completeParseRunEffect({
    actor: auditActor,
    chunks: parseResult.chunks,
    organizationId: input.values.organizationId,
    parseRunId: parseRun.id,
  })

  return {
    chunks: completed.chunks.map(serializeDocumentChunk),
    parseRun: serializeDocumentParseRun(completed.parseRun),
    sourceSpans: completed.sourceSpans.map(serializeDocumentSourceSpan),
  }
})

const listChunksEffect = Effect.fn("api.documents.service.listChunks")(function* (
  documents: DocumentsService,
  actor: ApiActorContext,
  input: {
    readonly documentVersionId: string
    readonly query: DocumentChunkListQuery
  }
) {
  yield* assertOrganizationAccessEffect(actor, input.query.organizationId)

  yield* documents.getDocumentVersionEffect({
    documentVersionId: input.documentVersionId,
    organizationId: input.query.organizationId,
  })

  const chunks = yield* documents.listDocumentChunksEffect({
    documentVersionId: input.documentVersionId,
    limit: input.query.limit,
    organizationId: input.query.organizationId,
  })

  return {
    chunks: chunks.map(serializeDocumentChunk),
    total: chunks.length,
  }
})

const assertOrganizationAccessEffect = Effect.fn("api.documents.service.assertOrganizationAccess")(
  function* (actor: ApiActorContext, organizationId: string) {
    if (actor.organizationId !== organizationId) {
      return yield* Effect.fail(
        new DocumentOrganizationForbiddenError({
          actorOrganizationId: actor.organizationId,
          organizationId,
        })
      )
    }
  }
)

function createAuditActor(actor: ApiActorContext): AuditActor {
  return {
    id: actor.apiKeyId,
    type: actor.actorType,
  }
}

function getTextByteSize(contentText: string): number {
  return new TextEncoder().encode(contentText).length
}

function createTextChecksum(contentText: string): string {
  return createHash("sha256").update(contentText).digest("hex")
}

function serializeDocument(document: DocumentRecord): DocumentResponse {
  return {
    createdAt: document.createdAt.toISOString(),
    createdByUserId: document.createdByUserId,
    description: document.description,
    id: document.id,
    organizationId: document.organizationId,
    sourceType: document.sourceType,
    status: document.status,
    title: document.title,
    updatedAt: document.updatedAt.toISOString(),
  }
}

function serializeDocumentVersion(version: DocumentVersionRecord): DocumentVersionResponse {
  return {
    byteSize: version.byteSize,
    checksumSha256: version.checksumSha256,
    contentType: version.contentType,
    createdAt: version.createdAt.toISOString(),
    documentId: version.documentId,
    id: version.id,
    organizationId: version.organizationId,
    originalFilename: version.originalFilename,
    sourceType: version.sourceType,
    status: version.status,
    storageObjectId: version.storageObjectId,
    versionNumber: version.versionNumber,
  }
}

function serializeDocumentParseRun(parseRun: DocumentParseRunRecord): DocumentParseRunResponse {
  return {
    chunkCount: parseRun.chunkCount,
    completedAt: parseRun.completedAt?.toISOString() ?? null,
    createdAt: parseRun.createdAt.toISOString(),
    documentId: parseRun.documentId,
    documentVersionId: parseRun.documentVersionId,
    errorMessage: parseRun.errorMessage,
    failedAt: parseRun.failedAt?.toISOString() ?? null,
    id: parseRun.id,
    organizationId: parseRun.organizationId,
    parserType: parseRun.parserType,
    startedAt: parseRun.startedAt?.toISOString() ?? null,
    status: parseRun.status,
    updatedAt: parseRun.updatedAt.toISOString(),
  }
}

function serializeDocumentChunk(chunk: DocumentChunkRecord): DocumentChunkResponse {
  return {
    chunkIndex: chunk.chunkIndex,
    contentHash: chunk.contentHash,
    contentText: chunk.contentText,
    createdAt: chunk.createdAt.toISOString(),
    documentId: chunk.documentId,
    documentParseRunId: chunk.documentParseRunId,
    documentVersionId: chunk.documentVersionId,
    id: chunk.id,
    organizationId: chunk.organizationId,
    tokenCount: chunk.tokenCount,
  }
}

function serializeDocumentSourceSpan(
  sourceSpan: DocumentSourceSpanRecord
): DocumentSourceSpanResponse {
  return {
    createdAt: sourceSpan.createdAt.toISOString(),
    documentChunkId: sourceSpan.documentChunkId,
    documentId: sourceSpan.documentId,
    documentVersionId: sourceSpan.documentVersionId,
    endOffset: sourceSpan.endOffset,
    id: sourceSpan.id,
    organizationId: sourceSpan.organizationId,
    pageNumber: sourceSpan.pageNumber,
    spanKind: sourceSpan.spanKind,
    startOffset: sourceSpan.startOffset,
  }
}
