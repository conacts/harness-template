import { createHash } from "node:crypto"

import type { AuditActor } from "@repo/audit"
import type { ApiActorContext, ApiPermissionSet } from "@repo/auth"
import {
  createDocumentsService,
  createPlainTextDocumentParser,
  isSupportedUploadedTextContentType,
  normalizeContentType,
  plainTextContentType,
  type DocumentChunkRecord,
  type DocumentParserFailure,
  type DocumentParseRunRecord,
  type DocumentRecord,
  type DocumentSourceSpanRecord,
  type DocumentVersionRecord,
  type DocumentsAccessAuthorizationInput,
  DocumentsInputError,
  type DocumentsService,
  requireDocumentAccessEffect,
} from "@repo/documents"
import {
  STORAGE_OBJECT_STATUSES,
  StorageObjectNotFoundError,
  createStorageService,
  type StorageError,
  type StorageObjectOwner,
  type StorageObjectRecord,
  type StorageService,
} from "@repo/storage"
import { Effect } from "effect"

import {
  DocumentOrganizationForbiddenError,
  DocumentStorageObjectNotFoundError,
  DocumentStorageOperationError,
  DocumentVersionContentMismatchError,
  type DocumentsApiServiceError,
} from "./errors.js"
import type {
  CreateUploadedTextDocumentVersionRequest,
  CreateDocumentRequest,
  CreateTextDocumentVersionRequest,
  DocumentChunkListQuery,
  DocumentChunkListResponse,
  DocumentChunkResponse,
  DocumentParseRunResponse,
  DocumentResponse,
  DocumentSourceSpanResponse,
  DocumentStorageObjectResponse,
  DocumentVersionResponse,
  FinalizeUploadedTextDocumentVersionRequest,
  ParseStorageBackedTextDocumentVersionRequest,
  ParseUploadedTextDocumentVersionRequest,
  ParseTextDocumentVersionRequest,
  ParseTextDocumentVersionResponse,
  ReserveTextDocumentUploadRequest,
  ReserveTextDocumentUploadResponse,
  UploadedTextDocumentVersionResponse,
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
  readonly createUploadedTextVersionEffect: (
    actor: ApiActorContext,
    input: {
      readonly documentId: string
      readonly values: CreateUploadedTextDocumentVersionRequest
    }
  ) => DocumentsApiServiceEffect<UploadedTextDocumentVersionResponse>
  readonly finalizeUploadedTextVersionEffect: (
    actor: ApiActorContext,
    input: {
      readonly documentId: string
      readonly values: FinalizeUploadedTextDocumentVersionRequest
    }
  ) => DocumentsApiServiceEffect<UploadedTextDocumentVersionResponse>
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
  readonly parseUploadedTextVersionEffect: (
    actor: ApiActorContext,
    input: {
      readonly documentVersionId: string
      readonly values: ParseUploadedTextDocumentVersionRequest
    }
  ) => DocumentsApiServiceEffect<ParseTextDocumentVersionResponse>
  readonly parseStorageBackedTextVersionEffect: (
    actor: ApiActorContext,
    input: {
      readonly documentVersionId: string
      readonly values: ParseStorageBackedTextDocumentVersionRequest
    }
  ) => DocumentsApiServiceEffect<ParseTextDocumentVersionResponse>
  readonly reserveTextUploadEffect: (
    actor: ApiActorContext,
    input: {
      readonly documentId: string
      readonly values: ReserveTextDocumentUploadRequest
    }
  ) => DocumentsApiServiceEffect<ReserveTextDocumentUploadResponse>
}

export type CreateDocumentsApiServiceOptions = {
  readonly documents?: DocumentsService
  readonly storage?: StorageService
}

export function createDocumentsApiService(
  options: CreateDocumentsApiServiceOptions = {}
): DocumentsApiService {
  const storage = options.storage ?? createStorageService()
  const documents = options.documents ?? createDocumentsService({ storage })

  return {
    createDocumentEffect: (actor, input) => createDocumentEffect(documents, actor, input),
    createTextVersionEffect: (actor, input) => createTextVersionEffect(documents, actor, input),
    createUploadedTextVersionEffect: (actor, input) =>
      createUploadedTextVersionEffect(documents, storage, actor, input),
    finalizeUploadedTextVersionEffect: (actor, input) =>
      finalizeUploadedTextVersionEffect(documents, storage, actor, input),
    listChunksEffect: (actor, input) => listChunksEffect(documents, actor, input),
    parseTextVersionEffect: (actor, input) => parseTextVersionEffect(documents, actor, input),
    parseUploadedTextVersionEffect: (actor, input) =>
      parseUploadedTextVersionEffect(documents, actor, input),
    parseStorageBackedTextVersionEffect: (actor, input) =>
      parseStorageBackedTextVersionEffect(documents, actor, input),
    reserveTextUploadEffect: (actor, input) =>
      reserveTextUploadEffect(documents, storage, actor, input),
  }
}

const createDocumentEffect = Effect.fn("api.documents.service.createDocument")(function* (
  documents: DocumentsService,
  actor: ApiActorContext,
  input: CreateDocumentRequest
) {
  yield* assertOrganizationAccessEffect(actor, input.organizationId)
  const authorization = createAccessAuthorization(actor)

  const document = yield* documents.createDocumentEffect({
    actor: createAuditActor(actor),
    authorization,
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
  const authorization = createAccessAuthorization(actor)

  const version = yield* documents.createDocumentVersionEffect({
    actor: createAuditActor(actor),
    authorization,
    byteSize: getTextByteSize(input.values.contentText),
    checksumSha256: createTextChecksum(input.values.contentText),
    contentType: plainTextContentType,
    documentId: input.documentId,
    organizationId: input.values.organizationId,
    originalFilename: input.values.originalFilename,
    sourceType: "pasted_text",
  })

  return serializeDocumentVersion(version)
})

const reserveTextUploadEffect = Effect.fn("api.documents.service.reserveTextUpload")(function* (
  documents: DocumentsService,
  storage: StorageService,
  actor: ApiActorContext,
  input: {
    readonly documentId: string
    readonly values: ReserveTextDocumentUploadRequest
  }
) {
  yield* assertOrganizationAccessEffect(actor, input.values.organizationId)
  const authorization = createAccessAuthorization(actor)
  yield* requireDocumentAccessEffect({
    actionId: "documents.version.upload.text.reserve",
    authorization,
    organizationId: input.values.organizationId,
    resourceType: "document_version",
  })
  yield* documents.getDocumentEffect({
    documentId: input.documentId,
    organizationId: input.values.organizationId,
  })
  const contentType = yield* normalizeUploadedTextContentTypeEffect(input.values.contentType)

  const storageObject = yield* storage
    .reserveStorageObjectEffect({
      byteSize: input.values.byteSize,
      checksumSha256: input.values.checksumSha256,
      contentType,
      originalFilename: input.values.originalFilename,
      owner: createOrganizationStorageOwner(input.values.organizationId),
      purpose: "document",
      visibility: "organization",
    })
    .pipe(
      Effect.mapError((error: StorageError) =>
        createStorageOperationError({
          error,
          operation: "reserveTextUpload",
        })
      )
    )

  return {
    storageObject: serializeStorageObject(storageObject),
  } satisfies ReserveTextDocumentUploadResponse
})

const createUploadedTextVersionEffect = Effect.fn(
  "api.documents.service.createUploadedTextVersion"
)(function* (
  documents: DocumentsService,
  storage: StorageService,
  actor: ApiActorContext,
  input: {
    readonly documentId: string
    readonly values: CreateUploadedTextDocumentVersionRequest
  }
) {
  yield* assertOrganizationAccessEffect(actor, input.values.organizationId)
  const authorization = createAccessAuthorization(actor)
  yield* requireDocumentAccessEffect({
    actionId: "documents.version.upload.text.create",
    authorization,
    organizationId: input.values.organizationId,
    resourceType: "document_version",
  })
  yield* documents.getDocumentEffect({
    documentId: input.documentId,
    organizationId: input.values.organizationId,
  })

  const contentType = yield* normalizeUploadedTextContentTypeEffect(input.values.contentType)
  const checksumSha256 = createTextChecksum(input.values.contentText)
  const reserved = yield* storage
    .reserveStorageObjectEffect({
      byteSize: getTextByteSize(input.values.contentText),
      checksumSha256,
      contentType,
      originalFilename: input.values.originalFilename,
      owner: createOrganizationStorageOwner(input.values.organizationId),
      purpose: "document",
      visibility: "organization",
    })
    .pipe(
      Effect.mapError((error: StorageError) =>
        createStorageOperationError({
          error,
          operation: "reserveTextUpload",
        })
      )
    )
  const uploaded = yield* storage
    .uploadReservedStorageObjectEffect({
      body: input.values.contentText,
      checksumSha256,
      owner: createOrganizationStorageOwner(input.values.organizationId),
      storageObjectId: reserved.id,
    })
    .pipe(
      Effect.mapError((error: StorageError) =>
        createStorageOperationError({
          error,
          operation: "uploadTextVersion",
          storageObjectId: reserved.id,
        })
      )
    )
  const version = yield* documents.createUploadDocumentVersionEffect({
    actionId: "documents.version.upload.text.create",
    actor: createAuditActor(actor),
    authorization,
    documentId: input.documentId,
    organizationId: input.values.organizationId,
    storageObjectId: uploaded.storageObject.id,
  })

  return {
    storageObject: serializeStorageObject(uploaded.storageObject),
    version: serializeDocumentVersion(version),
  } satisfies UploadedTextDocumentVersionResponse
})

const finalizeUploadedTextVersionEffect = Effect.fn(
  "api.documents.service.finalizeUploadedTextVersion"
)(function* (
  documents: DocumentsService,
  storage: StorageService,
  actor: ApiActorContext,
  input: {
    readonly documentId: string
    readonly values: FinalizeUploadedTextDocumentVersionRequest
  }
) {
  yield* assertOrganizationAccessEffect(actor, input.values.organizationId)
  const authorization = createAccessAuthorization(actor)
  yield* requireDocumentAccessEffect({
    actionId: "documents.version.upload.text.finalize",
    authorization,
    organizationId: input.values.organizationId,
    resourceType: "document_version",
  })
  yield* documents.getDocumentEffect({
    documentId: input.documentId,
    organizationId: input.values.organizationId,
  })

  const storageObject = yield* storage
    .getStorageObjectEffect({
      owner: createOrganizationStorageOwner(input.values.organizationId),
      storageObjectId: input.values.storageObjectId,
    })
    .pipe(
      Effect.mapError((error: StorageError) =>
        createStorageOperationError({
          error,
          operation: "finalizeUploadedTextVersion",
          storageObjectId: input.values.storageObjectId,
        })
      )
    )
  yield* assertUploadedTextStorageObjectEffect(storageObject)

  const version = yield* documents.createUploadDocumentVersionEffect({
    actionId: "documents.version.upload.text.finalize",
    actor: createAuditActor(actor),
    authorization,
    documentId: input.documentId,
    organizationId: input.values.organizationId,
    storageObjectId: storageObject.id,
  })

  return {
    storageObject: serializeStorageObject(storageObject),
    version: serializeDocumentVersion(version),
  } satisfies UploadedTextDocumentVersionResponse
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
  const authorization = createAccessAuthorization(actor)
  yield* requireDocumentAccessEffect({
    actionId: "documents.version.parse",
    authorization,
    organizationId: input.values.organizationId,
    resourceType: "document_version",
  })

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
    authorization,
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
            authorization,
            errorMessage: error.message,
            organizationId: input.values.organizationId,
            parseRunId: parseRun.id,
          })
          .pipe(Effect.flatMap(() => Effect.fail(error)))
      )
    )
  const completed = yield* documents.completeParseRunEffect({
    actor: auditActor,
    authorization,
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

const parseUploadedTextVersionEffect = Effect.fn("api.documents.service.parseUploadedTextVersion")(
  function* (
    documents: DocumentsService,
    actor: ApiActorContext,
    input: {
      readonly documentVersionId: string
      readonly values: ParseUploadedTextDocumentVersionRequest
    }
  ) {
    yield* assertOrganizationAccessEffect(actor, input.values.organizationId)
    const authorization = createAccessAuthorization(actor)
    yield* requireDocumentAccessEffect({
      actionId: "documents.version.upload.text.parse",
      authorization,
      organizationId: input.values.organizationId,
      resourceType: "document_version",
    })

    const completed = yield* documents.parseUploadedTextDocumentVersionEffect({
      actionId: "documents.version.upload.text.parse",
      actor: createAuditActor(actor),
      authorization,
      documentVersionId: input.documentVersionId,
      maxChunkCharacters: input.values.maxChunkCharacters,
      organizationId: input.values.organizationId,
    })

    return {
      chunks: completed.chunks.map(serializeDocumentChunk),
      parseRun: serializeDocumentParseRun(completed.parseRun),
      sourceSpans: completed.sourceSpans.map(serializeDocumentSourceSpan),
    } satisfies ParseTextDocumentVersionResponse
  }
)

const parseStorageBackedTextVersionEffect = Effect.fn(
  "api.documents.service.parseStorageBackedTextVersion"
)(function* (
  documents: DocumentsService,
  actor: ApiActorContext,
  input: {
    readonly documentVersionId: string
    readonly values: ParseStorageBackedTextDocumentVersionRequest
  }
) {
  yield* assertOrganizationAccessEffect(actor, input.values.organizationId)
  const authorization = createAccessAuthorization(actor)
  yield* requireDocumentAccessEffect({
    actionId: "documents.version.storage.text.parse",
    authorization,
    organizationId: input.values.organizationId,
    resourceType: "document_version",
  })

  const completed = yield* documents.parseStorageBackedTextDocumentVersionEffect({
    actionId: "documents.version.storage.text.parse",
    actor: createAuditActor(actor),
    authorization,
    documentVersionId: input.documentVersionId,
    maxChunkCharacters: input.values.maxChunkCharacters,
    organizationId: input.values.organizationId,
  })

  return {
    chunks: completed.chunks.map(serializeDocumentChunk),
    parseRun: serializeDocumentParseRun(completed.parseRun),
    sourceSpans: completed.sourceSpans.map(serializeDocumentSourceSpan),
  } satisfies ParseTextDocumentVersionResponse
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
  const authorization = createAccessAuthorization(actor)
  yield* requireDocumentAccessEffect({
    actionId: "documents.chunks.list",
    authorization,
    organizationId: input.query.organizationId,
    resourceType: "document_chunk",
  })

  yield* documents.getDocumentVersionEffect({
    documentVersionId: input.documentVersionId,
    organizationId: input.query.organizationId,
  })

  const chunks = yield* documents.listDocumentChunksEffect({
    authorization,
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

const assertUploadedTextStorageObjectEffect = Effect.fn(
  "api.documents.service.assertUploadedTextStorageObject"
)(function* (storageObject: StorageObjectRecord) {
  if (!isSupportedUploadedTextContentType(storageObject.contentType)) {
    return yield* Effect.fail(
      new DocumentsInputError({
        field: "storageObjectId",
        message:
          "Finalizing uploaded text document versions requires a text/plain, Markdown, or CSV storage object.",
      })
    )
  }
})

const normalizeUploadedTextContentTypeEffect = Effect.fn(
  "api.documents.service.normalizeUploadedTextContentType"
)(function* (contentType: string | undefined) {
  const normalized = normalizeContentType(contentType ?? plainTextContentType)

  if (!isSupportedUploadedTextContentType(normalized)) {
    return yield* Effect.fail(
      new DocumentsInputError({
        field: "contentType",
        message:
          "Uploaded text document versions support text/plain, Markdown, and CSV content types only.",
      })
    )
  }

  return normalized
})

function createAuditActor(actor: ApiActorContext): AuditActor {
  return {
    id: actor.apiKeyId,
    type: actor.actorType,
  }
}

function createAccessAuthorization(actor: ApiActorContext): DocumentsAccessAuthorizationInput {
  return {
    actor: {
      apiKeyId: actor.apiKeyId,
      configId: actor.configId,
      environment: actor.environment,
      organizationId: actor.organizationId,
      type: "api_key",
    },
    permissionGrants: createAccessPermissionGrants(actor.permissions),
  }
}

function createAccessPermissionGrants(
  permissions: ApiPermissionSet
): DocumentsAccessAuthorizationInput["permissionGrants"] {
  return Object.entries(permissions)
    .map(([resource, actions]) => ({
      permissions: [...new Set(actions)].sort(),
      resource,
    }))
    .sort((left, right) => left.resource.localeCompare(right.resource))
}

function getTextByteSize(contentText: string): number {
  return new TextEncoder().encode(contentText).length
}

function createTextChecksum(contentText: string): string {
  return createHash("sha256").update(contentText).digest("hex")
}

function createOrganizationStorageOwner(organizationId: string): StorageObjectOwner {
  return {
    organizationId,
    type: "organization",
  }
}

function createStorageOperationError(input: {
  readonly error: StorageError
  readonly operation: string
  readonly storageObjectId?: string | null
}): DocumentStorageObjectNotFoundError | DocumentStorageOperationError {
  if (input.error instanceof StorageObjectNotFoundError && input.storageObjectId) {
    return new DocumentStorageObjectNotFoundError({
      storageObjectId: input.storageObjectId,
    })
  }

  return new DocumentStorageOperationError({
    cause: input.error,
    operation: input.operation,
    storageObjectId: input.storageObjectId,
  })
}

function serializeStorageObject(storageObject: StorageObjectRecord): DocumentStorageObjectResponse {
  return {
    byteSize: storageObject.byteSize,
    checksumSha256: storageObject.checksumSha256,
    contentType: storageObject.contentType,
    createdAt: storageObject.createdAt.toISOString(),
    id: storageObject.id,
    objectKey: storageObject.objectKey,
    organizationId: storageObject.organizationId,
    originalFilename: storageObject.originalFilename,
    status: serializeStorageObjectStatus(storageObject.status),
    updatedAt: storageObject.updatedAt.toISOString(),
  }
}

function serializeStorageObjectStatus(status: string): DocumentStorageObjectResponse["status"] {
  for (const storageStatus of STORAGE_OBJECT_STATUSES) {
    if (storageStatus === status) {
      return storageStatus
    }
  }

  throw new Error(`Unknown storage object status: ${status}`)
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
