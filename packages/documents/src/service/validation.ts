import { Effect } from "effect"

import type { DocumentSourceType } from "../documents.js"
import { DocumentsInputError } from "../errors.js"
import type { DocumentParseSourceSpan } from "../parser.js"
import type {
  CreateDocumentRecordInput,
  CreateNextDocumentVersionRecordInput,
  ListDocumentChunkRecordsInput,
} from "../repository.js"
import { defaultChunkListLimit, maxChunkListLimit } from "./dependencies.js"
import type {
  CompleteParseRunChunkInput,
  CreateDocumentInput,
  CreateDocumentVersionInput,
  ListDocumentChunksInput,
  StorageBackedDocumentVersionSourceType,
} from "./types.js"

type RequiredDocumentParseSourceSpan = {
  readonly endOffset: number | null
  readonly pageNumber: number | null
  readonly spanKind: DocumentParseSourceSpan["spanKind"]
  readonly startOffset: number | null
}

type NormalizedCompleteParseRunChunk = {
  readonly contentHash: string | null
  readonly contentText: string
  readonly index: number
  readonly sourceSpans: readonly RequiredDocumentParseSourceSpan[]
  readonly tokenCount: number | null
}

export const normalizeCreateDocumentInputEffect = Effect.fn(
  "documents.service.normalizeCreateDocument"
)(function* (args: {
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
})

export const normalizeCreateDocumentVersionInputEffect = Effect.fn(
  "documents.service.normalizeCreateVersion"
)(function* (args: {
  readonly allowStorageBackedSourceTypes?: readonly StorageBackedDocumentVersionSourceType[]
  readonly createVersionId: () => string
  readonly input: CreateDocumentVersionInput
  readonly now: () => Date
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

  if (
    isStorageBackedDocumentVersionSourceType(args.input.sourceType) &&
    !(args.allowStorageBackedSourceTypes?.includes(args.input.sourceType) ?? false)
  ) {
    return yield* Effect.fail(
      new DocumentsInputError({
        field: "sourceType",
        message: `${formatDocumentSourceType(args.input.sourceType)} document versions must use a storage-backed document version helper.`,
      })
    )
  }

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
  } satisfies CreateNextDocumentVersionRecordInput
})

function isStorageBackedDocumentVersionSourceType(
  sourceType: DocumentSourceType
): sourceType is StorageBackedDocumentVersionSourceType {
  return sourceType === "connector" || sourceType === "upload"
}

function formatDocumentSourceType(sourceType: StorageBackedDocumentVersionSourceType): string {
  if (sourceType === "upload") {
    return "Upload-backed"
  }

  return "Connector-backed"
}

export const normalizeListDocumentChunksInputEffect = Effect.fn(
  "documents.service.normalizeListChunks"
)(function* (input: ListDocumentChunksInput) {
  const organizationId = yield* normalizeRequiredTextEffect("organizationId", input.organizationId)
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

  if (
    (typeof documentVersionId !== "string" || documentVersionId.length === 0) &&
    (typeof parseRunId !== "string" || parseRunId.length === 0)
  ) {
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
  } satisfies ListDocumentChunkRecordsInput
})

export const normalizeCompleteParseRunChunksEffect = Effect.fn("documents.service.normalizeChunks")(
  function* (chunks: readonly CompleteParseRunChunkInput[]) {
    if (chunks.length === 0) {
      return yield* Effect.fail(
        new DocumentsInputError({
          field: "chunks",
          message: "Completing a document parse run requires at least one chunk.",
        })
      )
    }

    const normalized: NormalizedCompleteParseRunChunk[] = []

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

export const normalizeRequiredTextEffect = Effect.fn("documents.service.normalizeRequiredText")(
  function* (field: string, value: string) {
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
  }
)

export const normalizeOptionalTextEffect = Effect.fn("documents.service.normalizeOptionalText")(
  function* (field: string, value: string | null | undefined) {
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
  }
)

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

export const normalizeLimitEffect = Effect.fn("documents.service.normalizeLimit")(
  function* (input: {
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
  }
)
