import { Effect } from "effect"

import { AuditRepositoryError, createAuditService, type AuditService } from "@repo/audit"

import type { DocumentsAuditContext } from "./audit.js"
import {
  recordDocumentCreatedAuditEffect,
  recordDocumentParseCompletedAuditEffect,
  recordDocumentParseFailedAuditEffect,
  recordDocumentParseStartedAuditEffect,
  recordDocumentVersionCreatedAuditEffect,
} from "./audit.js"
import {
  DocumentsInputError,
  DocumentsNotFoundError,
  DocumentsParseRunStateError,
  DocumentsRepositoryError,
  type DocumentsServiceError,
} from "./errors.js"
import type { DocumentSourceType } from "./documents.js"
import type {
  CreateDocumentChunkRecordInput,
  CreateDocumentRecordInput,
  CreateDocumentSourceSpanRecordInput,
  CreateDocumentVersionRecordInput,
  DocumentChunkRecord,
  DocumentParseRunRecord,
  DocumentRecord,
  DocumentSourceSpanRecord,
  DocumentVersionRecord,
  DocumentsRepository,
} from "./repository.js"
import { createDefaultDocumentsRepositoryEffect } from "./repository.js"
import type { DocumentParseSourceSpan } from "./parser.js"

export type DocumentsHealth = {
  readonly ok: true
  readonly packageName: string
}

export type CreateDocumentInput = {
  readonly createdByUserId?: string | null
  readonly description?: string | null
  readonly organizationId: string
  readonly sourceType: DocumentSourceType
  readonly title: string
} & DocumentsAuditContext

export type CreateDocumentVersionInput = {
  readonly byteSize?: number
  readonly checksumSha256?: string | null
  readonly contentType: string
  readonly documentId: string
  readonly organizationId: string
  readonly originalFilename?: string | null
  readonly sourceType: DocumentSourceType
  readonly storageObjectId?: string | null
} & DocumentsAuditContext

export type GetDocumentInput = {
  readonly documentId: string
  readonly organizationId: string
}

export type GetDocumentVersionInput = {
  readonly documentVersionId: string
  readonly organizationId: string
}

export type ListDocumentsInput = {
  readonly limit?: number
  readonly organizationId: string
}

export type StartParseRunInput = {
  readonly documentVersionId: string
  readonly organizationId: string
  readonly parserType: string
} & DocumentsAuditContext

export type CompleteParseRunChunkInput = {
  readonly contentHash?: string | null
  readonly contentText: string
  readonly sourceSpans?: readonly DocumentParseSourceSpan[]
  readonly tokenCount?: number | null
}

export type CompleteParseRunInput = {
  readonly chunks: readonly CompleteParseRunChunkInput[]
  readonly organizationId: string
  readonly parseRunId: string
} & DocumentsAuditContext

export type CompleteParseRunResult = {
  readonly chunks: readonly DocumentChunkRecord[]
  readonly parseRun: DocumentParseRunRecord
  readonly sourceSpans: readonly DocumentSourceSpanRecord[]
}

export type FailParseRunInput = {
  readonly errorMessage: string
  readonly organizationId: string
  readonly parseRunId: string
} & DocumentsAuditContext

export type ListDocumentChunksInput = {
  readonly documentVersionId?: string
  readonly limit?: number
  readonly organizationId: string
  readonly parseRunId?: string
}

export type DocumentsServiceEffect<T> = Effect.Effect<T, DocumentsServiceError>

export type DocumentsService = {
  readonly checkHealthEffect: () => DocumentsServiceEffect<DocumentsHealth>
  readonly completeParseRunEffect: (
    input: CompleteParseRunInput
  ) => DocumentsServiceEffect<CompleteParseRunResult>
  readonly createDocumentEffect: (
    input: CreateDocumentInput
  ) => DocumentsServiceEffect<DocumentRecord>
  readonly createDocumentVersionEffect: (
    input: CreateDocumentVersionInput
  ) => DocumentsServiceEffect<DocumentVersionRecord>
  readonly failParseRunEffect: (
    input: FailParseRunInput
  ) => DocumentsServiceEffect<DocumentParseRunRecord>
  readonly getDocumentEffect: (input: GetDocumentInput) => DocumentsServiceEffect<DocumentRecord>
  readonly getDocumentVersionEffect: (
    input: GetDocumentVersionInput
  ) => DocumentsServiceEffect<DocumentVersionRecord>
  readonly listDocumentChunksEffect: (
    input: ListDocumentChunksInput
  ) => DocumentsServiceEffect<DocumentChunkRecord[]>
  readonly listDocumentsEffect: (
    input: ListDocumentsInput
  ) => DocumentsServiceEffect<DocumentRecord[]>
  readonly startParseRunEffect: (
    input: StartParseRunInput
  ) => DocumentsServiceEffect<DocumentParseRunRecord>
}

export type CreateDocumentsServiceOptions = {
  readonly createChunkId?: () => string
  readonly createDocumentId?: () => string
  readonly createParseRunId?: () => string
  readonly createSourceSpanId?: () => string
  readonly createVersionId?: () => string
  readonly getAuditService?: () => Promise<AuditService> | AuditService
  readonly getRepository?: () => Promise<DocumentsRepository> | DocumentsRepository
  readonly now?: () => Date
  readonly packageName?: string
}

const defaultDocumentListLimit = 100
const maxDocumentListLimit = 500
const defaultChunkListLimit = 100
const maxChunkListLimit = 1000

export function createDocumentsService(
  options: CreateDocumentsServiceOptions = {}
): DocumentsService {
  const createChunkId = options.createChunkId ?? createDocumentChunkId
  const createDocumentIdValue = options.createDocumentId ?? createDocumentId
  const createParseRunId = options.createParseRunId ?? createDocumentParseRunId
  const createSourceSpanId = options.createSourceSpanId ?? createDocumentSourceSpanId
  const createVersionId = options.createVersionId ?? createDocumentVersionId
  const getAuditService = options.getAuditService
  const getRepository = options.getRepository
  const now = options.now ?? (() => new Date())
  const packageName = options.packageName ?? "@repo/documents"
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
  const resolveAuditServiceEffect = Effect.fn("documents.service.resolveAuditService")(
    function* () {
      if (!getAuditService) {
        return createAuditService()
      }

      return yield* Effect.tryPromise({
        try: () => Promise.resolve(getAuditService()),
        catch: (cause) =>
          new AuditRepositoryError({
            cause,
            operation: "resolveDocumentsAuditService",
          }),
      })
    }
  )
  const checkHealthEffect = Effect.fn("documents.service.checkHealth")(() =>
    Effect.succeed({
      ok: true,
      packageName,
    } satisfies DocumentsHealth)
  )
  const createDocumentEffect = Effect.fn("documents.service.createDocument")(function* (
    input: CreateDocumentInput
  ) {
    const repository = yield* resolveRepositoryEffect()
    const auditService = yield* resolveAuditServiceEffect()
    const recordInput = yield* normalizeCreateDocumentInputEffect({
      createDocumentId: createDocumentIdValue,
      input,
      now,
    })
    const document = yield* repository.createDocumentEffect(recordInput)

    yield* recordDocumentCreatedAuditEffect(auditService, {
      actor: input.actor,
      context: input.context,
      document,
    })

    return document
  })
  const createDocumentVersionEffect = Effect.fn("documents.service.createVersion")(function* (
    input: CreateDocumentVersionInput
  ) {
    const repository = yield* resolveRepositoryEffect()
    const auditService = yield* resolveAuditServiceEffect()
    const document = yield* getDocumentRecordEffect(repository, {
      documentId: input.documentId,
      organizationId: input.organizationId,
    })
    const versions = yield* repository.listDocumentVersionsEffect({
      documentId: document.id,
      organizationId: document.organizationId,
    })
    const recordInput = yield* normalizeCreateDocumentVersionInputEffect({
      createVersionId,
      input,
      now,
      versionNumber: getNextVersionNumber(versions),
    })
    const version = yield* repository.createDocumentVersionEffect(recordInput)

    yield* recordDocumentVersionCreatedAuditEffect(auditService, {
      actor: input.actor,
      context: input.context,
      version,
    })

    return version
  })
  const getDocumentEffect = Effect.fn("documents.service.getDocument")(function* (
    input: GetDocumentInput
  ) {
    const repository = yield* resolveRepositoryEffect()

    return yield* getDocumentRecordEffect(repository, input)
  })
  const getDocumentVersionEffect = Effect.fn("documents.service.getVersion")(function* (
    input: GetDocumentVersionInput
  ) {
    const repository = yield* resolveRepositoryEffect()

    return yield* getDocumentVersionRecordEffect(repository, input)
  })
  const listDocumentsEffect = Effect.fn("documents.service.listDocuments")(function* (
    input: ListDocumentsInput
  ) {
    const repository = yield* resolveRepositoryEffect()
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
  const startParseRunEffect = Effect.fn("documents.service.startParseRun")(function* (
    input: StartParseRunInput
  ) {
    const repository = yield* resolveRepositoryEffect()
    const auditService = yield* resolveAuditServiceEffect()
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
    const createdAt = now()
    const parseRun = yield* repository.createDocumentParseRunEffect({
      chunkCount: 0,
      createdAt,
      documentId: version.documentId,
      documentVersionId: version.id,
      id: yield* normalizeRequiredTextEffect("id", createParseRunId()),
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
  const completeParseRunEffect = Effect.fn("documents.service.completeParseRun")(function* (
    input: CompleteParseRunInput
  ) {
    const repository = yield* resolveRepositoryEffect()
    const auditService = yield* resolveAuditServiceEffect()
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
        createdAt: now(),
        documentId: parseRun.documentId,
        documentParseRunId: parseRun.id,
        documentVersionId: parseRun.documentVersionId,
        chunkIndex: chunk.index,
        id: yield* normalizeRequiredTextEffect("id", createChunkId()),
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
          id: yield* normalizeRequiredTextEffect("id", createSourceSpanId()),
          organizationId,
          pageNumber: sourceSpan.pageNumber,
          spanKind: sourceSpan.spanKind,
          startOffset: sourceSpan.startOffset,
        } satisfies CreateDocumentSourceSpanRecordInput)

        sourceSpanRecords.push(sourceSpanRecord)
      }
    }

    const completedAt = now()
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

    yield* recordDocumentParseCompletedAuditEffect(auditService, {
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
    const repository = yield* resolveRepositoryEffect()
    const auditService = yield* resolveAuditServiceEffect()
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

    const failedAt = now()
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

    yield* recordDocumentParseFailedAuditEffect(auditService, {
      actor: input.actor,
      context: input.context,
      parseRun: failed,
    })

    return failed
  })
  const listDocumentChunksEffect = Effect.fn("documents.service.listChunks")(function* (
    input: ListDocumentChunksInput
  ) {
    const repository = yield* resolveRepositoryEffect()
    const normalized = yield* normalizeListDocumentChunksInputEffect(input)

    return yield* repository.listDocumentChunksEffect(normalized)
  })

  return {
    checkHealthEffect,
    completeParseRunEffect,
    createDocumentEffect,
    createDocumentVersionEffect,
    failParseRunEffect,
    getDocumentEffect,
    getDocumentVersionEffect,
    listDocumentChunksEffect,
    listDocumentsEffect,
    startParseRunEffect,
  }
}

export function createDocumentId(): string {
  return `doc_${crypto.randomUUID()}`
}

export function createDocumentVersionId(): string {
  return `docver_${crypto.randomUUID()}`
}

export function createDocumentParseRunId(): string {
  return `docparse_${crypto.randomUUID()}`
}

export function createDocumentChunkId(): string {
  return `docchunk_${crypto.randomUUID()}`
}

export function createDocumentSourceSpanId(): string {
  return `docspan_${crypto.randomUUID()}`
}

const getDocumentRecordEffect = Effect.fn("documents.service.getDocumentRecord")(function* (
  repository: DocumentsRepository,
  input: GetDocumentInput
) {
  const organizationId = yield* normalizeRequiredTextEffect("organizationId", input.organizationId)
  const documentId = yield* normalizeRequiredTextEffect("documentId", input.documentId)
  const record = yield* repository.getDocumentEffect({
    documentId,
    organizationId,
  })

  if (!record) {
    return yield* Effect.fail(
      new DocumentsNotFoundError({
        resourceId: documentId,
        resourceType: "document",
      })
    )
  }

  return record
})

const getDocumentVersionRecordEffect = Effect.fn("documents.service.getVersionRecord")(function* (
  repository: DocumentsRepository,
  input: {
    readonly documentVersionId: string
    readonly organizationId: string
  }
) {
  const organizationId = yield* normalizeRequiredTextEffect("organizationId", input.organizationId)
  const documentVersionId = yield* normalizeRequiredTextEffect(
    "documentVersionId",
    input.documentVersionId
  )
  const record = yield* repository.getDocumentVersionEffect({
    documentVersionId,
    organizationId,
  })

  if (!record) {
    return yield* Effect.fail(
      new DocumentsNotFoundError({
        resourceId: documentVersionId,
        resourceType: "document_version",
      })
    )
  }

  return record
})

const getDocumentParseRunRecordEffect = Effect.fn("documents.service.getParseRunRecord")(function* (
  repository: DocumentsRepository,
  input: {
    readonly organizationId: string
    readonly parseRunId: string
  }
) {
  const organizationId = yield* normalizeRequiredTextEffect("organizationId", input.organizationId)
  const parseRunId = yield* normalizeRequiredTextEffect("parseRunId", input.parseRunId)
  const record = yield* repository.getDocumentParseRunEffect({
    organizationId,
    parseRunId,
  })

  if (!record) {
    return yield* Effect.fail(
      new DocumentsNotFoundError({
        resourceId: parseRunId,
        resourceType: "document_parse_run",
      })
    )
  }

  return record
})

const normalizeCreateDocumentInputEffect = Effect.fn("documents.service.normalizeCreateDocument")(
  function* (args: {
    readonly createDocumentId: () => string
    readonly input: CreateDocumentInput
    readonly now: () => Date
  }) {
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      args.input.organizationId
    )
    const title = yield* normalizeRequiredTextEffect("title", args.input.title)
    const description = yield* normalizeOptionalTextEffect("description", args.input.description)
    const createdByUserId = yield* normalizeOptionalTextEffect(
      "createdByUserId",
      args.input.createdByUserId
    )
    const id = yield* normalizeRequiredTextEffect("id", args.createDocumentId())
    const createdAt = args.now()

    return {
      createdAt,
      createdByUserId,
      description,
      id,
      organizationId,
      sourceType: args.input.sourceType,
      status: "active",
      title,
      updatedAt: createdAt,
    } satisfies CreateDocumentRecordInput
  }
)

const normalizeCreateDocumentVersionInputEffect = Effect.fn(
  "documents.service.normalizeCreateVersion"
)(function* (args: {
  readonly createVersionId: () => string
  readonly input: CreateDocumentVersionInput
  readonly now: () => Date
  readonly versionNumber: number
}) {
  const organizationId = yield* normalizeRequiredTextEffect(
    "organizationId",
    args.input.organizationId
  )
  const documentId = yield* normalizeRequiredTextEffect("documentId", args.input.documentId)
  const contentType = yield* normalizeRequiredTextEffect("contentType", args.input.contentType)
  const originalFilename = yield* normalizeOptionalTextEffect(
    "originalFilename",
    args.input.originalFilename
  )
  const checksumSha256 = yield* normalizeOptionalTextEffect(
    "checksumSha256",
    args.input.checksumSha256
  )
  const storageObjectId = yield* normalizeOptionalTextEffect(
    "storageObjectId",
    args.input.storageObjectId
  )
  const byteSize = yield* normalizeNonNegativeSafeIntegerEffect(
    "byteSize",
    args.input.byteSize ?? 0
  )

  return {
    byteSize,
    checksumSha256,
    contentType,
    createdAt: args.now(),
    documentId,
    id: yield* normalizeRequiredTextEffect("id", args.createVersionId()),
    organizationId,
    originalFilename,
    sourceType: args.input.sourceType,
    status: "available",
    storageObjectId,
    versionNumber: args.versionNumber,
  } satisfies CreateDocumentVersionRecordInput
})

const normalizeListDocumentChunksInputEffect = Effect.fn("documents.service.normalizeListChunks")(
  function* (input: ListDocumentChunksInput) {
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const documentVersionId = yield* normalizeOptionalTextEffect(
      "documentVersionId",
      input.documentVersionId
    )
    const parseRunId = yield* normalizeOptionalTextEffect("parseRunId", input.parseRunId)
    const limit = yield* normalizeLimitEffect({
      defaultLimit: defaultChunkListLimit,
      field: "limit",
      maxLimit: maxChunkListLimit,
      value: input.limit,
    })

    if (!documentVersionId && !parseRunId) {
      return yield* Effect.fail(
        new DocumentsInputError({
          field: "documentVersionId",
          message: "Document chunk listing requires documentVersionId or parseRunId.",
        })
      )
    }

    return {
      documentVersionId: documentVersionId ?? undefined,
      limit,
      organizationId,
      parseRunId: parseRunId ?? undefined,
    }
  }
)

const normalizeCompleteParseRunChunksEffect = Effect.fn("documents.service.normalizeChunks")(
  function* (chunks: readonly CompleteParseRunChunkInput[]) {
    if (chunks.length === 0) {
      return yield* Effect.fail(
        new DocumentsInputError({
          field: "chunks",
          message: "Completing a document parse run requires at least one chunk.",
        })
      )
    }

    const normalized: Array<{
      readonly contentHash: string | null
      readonly contentText: string
      readonly index: number
      readonly sourceSpans: readonly RequiredDocumentParseSourceSpan[]
      readonly tokenCount: number | null
    }> = []

    for (const [index, chunk] of chunks.entries()) {
      normalized.push({
        contentHash: yield* normalizeOptionalTextEffect(
          `chunks.${index}.contentHash`,
          chunk.contentHash
        ),
        contentText: yield* normalizeRequiredTextEffect(
          `chunks.${index}.contentText`,
          chunk.contentText
        ),
        index,
        sourceSpans: yield* normalizeCompleteParseRunSourceSpansEffect({
          fieldPrefix: `chunks.${index}.sourceSpans`,
          sourceSpans: chunk.sourceSpans ?? [],
        }),
        tokenCount:
          chunk.tokenCount === undefined || chunk.tokenCount === null
            ? null
            : yield* normalizeNonNegativeSafeIntegerEffect(
                `chunks.${index}.tokenCount`,
                chunk.tokenCount
              ),
      })
    }

    return normalized
  }
)

type RequiredDocumentParseSourceSpan = {
  readonly endOffset: number | null
  readonly pageNumber: number | null
  readonly spanKind: DocumentParseSourceSpan["spanKind"]
  readonly startOffset: number | null
}

const normalizeCompleteParseRunSourceSpansEffect = Effect.fn(
  "documents.service.normalizeSourceSpans"
)(function* (input: {
  readonly fieldPrefix: string
  readonly sourceSpans: readonly DocumentParseSourceSpan[]
}) {
  const sourceSpans: RequiredDocumentParseSourceSpan[] = []

  for (const [index, sourceSpan] of input.sourceSpans.entries()) {
    sourceSpans.push(
      yield* normalizeCompleteParseRunSourceSpanEffect({
        fieldPrefix: `${input.fieldPrefix}.${index}`,
        sourceSpan,
      })
    )
  }

  return sourceSpans
})

const normalizeCompleteParseRunSourceSpanEffect = Effect.fn(
  "documents.service.normalizeSourceSpan"
)(function* (input: {
  readonly fieldPrefix: string
  readonly sourceSpan: DocumentParseSourceSpan
}) {
  const startOffset = input.sourceSpan.startOffset ?? null
  const endOffset = input.sourceSpan.endOffset ?? null
  const pageNumber = input.sourceSpan.pageNumber ?? null

  if (input.sourceSpan.spanKind === "text_offset") {
    if (startOffset === null || endOffset === null) {
      return yield* Effect.fail(
        new DocumentsInputError({
          field: input.fieldPrefix,
          message: "Text offset source spans require startOffset and endOffset.",
        })
      )
    }

    if (!Number.isSafeInteger(startOffset) || startOffset < 0) {
      return yield* Effect.fail(
        new DocumentsInputError({
          field: `${input.fieldPrefix}.startOffset`,
          message: "Source span startOffset must be a non-negative safe integer.",
        })
      )
    }

    if (!Number.isSafeInteger(endOffset) || endOffset <= startOffset) {
      return yield* Effect.fail(
        new DocumentsInputError({
          field: `${input.fieldPrefix}.endOffset`,
          message: "Source span endOffset must be greater than startOffset.",
        })
      )
    }
  }

  if (input.sourceSpan.spanKind === "page" && pageNumber === null) {
    return yield* Effect.fail(
      new DocumentsInputError({
        field: `${input.fieldPrefix}.pageNumber`,
        message: "Page source spans require pageNumber.",
      })
    )
  }

  if (pageNumber !== null && (!Number.isSafeInteger(pageNumber) || pageNumber < 1)) {
    return yield* Effect.fail(
      new DocumentsInputError({
        field: `${input.fieldPrefix}.pageNumber`,
        message: "Source span pageNumber must be a positive safe integer.",
      })
    )
  }

  return {
    endOffset,
    pageNumber,
    spanKind: input.sourceSpan.spanKind,
    startOffset,
  } satisfies RequiredDocumentParseSourceSpan
})

const assertParseRunCanTransitionEffect = Effect.fn("documents.service.assertParseRunTransition")(
  function* (parseRun: DocumentParseRunRecord, transition: string) {
    if (parseRun.status === "completed" || parseRun.status === "failed") {
      return yield* Effect.fail(
        new DocumentsParseRunStateError({
          parseRunId: parseRun.id,
          status: parseRun.status,
          transition,
        })
      )
    }
  }
)

function getNextVersionNumber(versions: readonly DocumentVersionRecord[]): number {
  return Math.max(0, ...versions.map((version) => version.versionNumber)) + 1
}

const normalizeRequiredTextEffect = Effect.fn("documents.service.normalizeRequiredText")(function* (
  field: string,
  value: string
) {
  const normalized = value.trim()

  if (!normalized) {
    return yield* Effect.fail(
      new DocumentsInputError({
        field,
        message: `Documents ${field} must be a non-empty string.`,
      })
    )
  }

  return normalized
})

const normalizeOptionalTextEffect = Effect.fn("documents.service.normalizeOptionalText")(function* (
  field: string,
  value: string | null | undefined
) {
  if (value === null || value === undefined) {
    return null
  }

  const normalized = value.trim()

  if (!normalized) {
    return yield* Effect.fail(
      new DocumentsInputError({
        field,
        message: `Documents ${field} must be omitted or a non-empty string.`,
      })
    )
  }

  return normalized
})

const normalizeNonNegativeSafeIntegerEffect = Effect.fn(
  "documents.service.normalizeNonNegativeInteger"
)(function* (field: string, value: number) {
  if (!Number.isSafeInteger(value) || value < 0) {
    return yield* Effect.fail(
      new DocumentsInputError({
        field,
        message: `Documents ${field} must be a non-negative safe integer.`,
      })
    )
  }

  return value
})

const normalizeLimitEffect = Effect.fn("documents.service.normalizeLimit")(function* (input: {
  readonly defaultLimit: number
  readonly field: string
  readonly maxLimit: number
  readonly value: number | undefined
}) {
  if (input.value === undefined) {
    return input.defaultLimit
  }

  if (!Number.isSafeInteger(input.value) || input.value < 1 || input.value > input.maxLimit) {
    return yield* Effect.fail(
      new DocumentsInputError({
        field: input.field,
        message: `Documents ${input.field} must be a safe integer from 1 through ${input.maxLimit}.`,
      })
    )
  }

  return input.value
})
