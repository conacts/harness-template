import { Effect } from "effect"

import type {
  CreateDocumentChunkRecordInput,
  CreateDocumentParseRunRecordInput,
  CreateDocumentRecordInput,
  CreateDocumentSourceSpanRecordInput,
  CreateDocumentVersionRecordInput,
  DocumentChunkRecord,
  DocumentParseRunRecord,
  DocumentRecord,
  DocumentSourceSpanRecord,
  DocumentVersionRecord,
  DocumentsRepository,
  ListDocumentChunkRecordsInput,
  ListDocumentRecordsInput,
  ListDocumentSourceSpanRecordsInput,
  ListDocumentVersionRecordsInput,
  UpdateDocumentParseRunRecordInput,
} from "../repository.js"
import { compareRepositoryIds } from "../repository-ordering.js"
import { documentsTestDate } from "./types.js"

export type CreateMemoryDocumentsRepositoryOptions = {
  readonly chunks?: readonly DocumentChunkRecord[]
  readonly documents?: readonly DocumentRecord[]
  readonly now?: () => Date
  readonly parseRuns?: readonly DocumentParseRunRecord[]
  readonly sourceSpans?: readonly DocumentSourceSpanRecord[]
  readonly versions?: readonly DocumentVersionRecord[]
}

export function createMemoryDocumentsRepository(
  options: CreateMemoryDocumentsRepositoryOptions = {}
): DocumentsRepository {
  const now = options.now ?? (() => documentsTestDate)
  const documents = new Map<string, DocumentRecord>(
    (options.documents ?? []).map((record) => [record.id, record])
  )
  const versions = new Map<string, DocumentVersionRecord>(
    (options.versions ?? []).map((record) => [record.id, record])
  )
  const parseRuns = new Map<string, DocumentParseRunRecord>(
    (options.parseRuns ?? []).map((record) => [record.id, record])
  )
  const chunks = new Map<string, DocumentChunkRecord>(
    (options.chunks ?? []).map((record) => [record.id, record])
  )
  const sourceSpans = new Map<string, DocumentSourceSpanRecord>(
    (options.sourceSpans ?? []).map((record) => [record.id, record])
  )

  return {
    createDocumentChunkEffect: (input) =>
      Effect.sync(() => {
        const record = createDocumentChunkRecord(input, now())

        chunks.set(record.id, record)

        return record
      }),
    createDocumentEffect: (input) =>
      Effect.sync(() => {
        const record = createDocumentRecord(input, now())

        documents.set(record.id, record)

        return record
      }),
    createDocumentParseRunEffect: (input) =>
      Effect.sync(() => {
        const record = createDocumentParseRunRecord(input, now())

        parseRuns.set(record.id, record)

        return record
      }),
    createDocumentSourceSpanEffect: (input) =>
      Effect.sync(() => {
        const record = createDocumentSourceSpanRecord(input, now())

        sourceSpans.set(record.id, record)

        return record
      }),
    createDocumentVersionEffect: (input) =>
      Effect.sync(() => {
        const record = createDocumentVersionRecord(input, now())

        versions.set(record.id, record)

        return record
      }),
    createNextDocumentVersionEffect: (input) =>
      Effect.sync(() => {
        const record = createDocumentVersionRecord(
          {
            ...input,
            versionNumber: getNextDocumentVersionNumber(
              [...versions.values()].filter((version) =>
                matchesVersionInput(version, {
                  documentId: input.documentId,
                  organizationId: input.organizationId,
                })
              )
            ),
          },
          now()
        )

        versions.set(record.id, record)

        return record
      }),
    getDocumentEffect: (input) =>
      Effect.sync(() => {
        const record = documents.get(input.documentId)

        if (record?.organizationId !== input.organizationId) {
          return null
        }

        return record
      }),
    getDocumentChunkEffect: (input) =>
      Effect.sync(() => {
        const record = chunks.get(input.documentChunkId)

        if (record?.organizationId !== input.organizationId) {
          return null
        }

        return record
      }),
    getDocumentParseRunEffect: (input) =>
      Effect.sync(() => {
        const record = parseRuns.get(input.parseRunId)

        if (record?.organizationId !== input.organizationId) {
          return null
        }

        return record
      }),
    getDocumentSourceSpanEffect: (input) =>
      Effect.sync(() => {
        const record = sourceSpans.get(input.documentSourceSpanId)

        if (record?.organizationId !== input.organizationId) {
          return null
        }

        return record
      }),
    getDocumentVersionEffect: (input) =>
      Effect.sync(() => {
        const record = versions.get(input.documentVersionId)

        if (record?.organizationId !== input.organizationId) {
          return null
        }

        return record
      }),
    listDocumentChunksEffect: (input) =>
      Effect.sync(() =>
        [...chunks.values()]
          .filter((record) => matchesChunkInput(record, input))
          .sort(sortChunksAscending)
          .slice(0, input.limit)
      ),
    listDocumentSourceSpansEffect: (input) =>
      Effect.sync(() =>
        [...sourceSpans.values()]
          .filter((record) => matchesSourceSpanInput(record, input))
          .sort(sortSourceSpansAscending)
          .slice(0, input.limit)
      ),
    listDocumentVersionsEffect: (input) =>
      Effect.sync(() =>
        [...versions.values()]
          .filter((record) => matchesVersionInput(record, input))
          .sort(sortVersionsAscending)
      ),
    listDocumentsEffect: (input) =>
      Effect.sync(() =>
        [...documents.values()]
          .filter((record) => matchesDocumentInput(record, input))
          .sort(sortDocumentsDescending)
          .slice(0, input.limit)
      ),
    updateDocumentParseRunEffect: (input) =>
      Effect.sync(() => {
        const existing = parseRuns.get(input.parseRunId)

        if (existing?.organizationId !== input.organizationId) {
          return null
        }

        if (input.expectedStatus && existing.status !== input.expectedStatus) {
          return null
        }

        const record = updateDocumentParseRunRecord(existing, input)

        parseRuns.set(record.id, record)

        return record
      }),
  }
}

function createDocumentRecord(input: CreateDocumentRecordInput, createdAt: Date): DocumentRecord {
  return {
    createdAt: input.createdAt ?? createdAt,
    createdByUserId: input.createdByUserId ?? null,
    description: input.description ?? null,
    id: input.id,
    organizationId: input.organizationId,
    sourceType: input.sourceType,
    status: input.status ?? "active",
    title: input.title,
    updatedAt: input.updatedAt ?? createdAt,
  }
}

function createDocumentVersionRecord(
  input: CreateDocumentVersionRecordInput,
  createdAt: Date
): DocumentVersionRecord {
  return {
    byteSize: input.byteSize ?? 0,
    checksumSha256: input.checksumSha256 ?? null,
    contentType: input.contentType,
    createdAt: input.createdAt ?? createdAt,
    documentId: input.documentId,
    id: input.id,
    organizationId: input.organizationId,
    originalFilename: input.originalFilename ?? null,
    sourceType: input.sourceType,
    status: input.status ?? "available",
    storageObjectId: input.storageObjectId ?? null,
    versionNumber: input.versionNumber,
  }
}

function createDocumentParseRunRecord(
  input: CreateDocumentParseRunRecordInput,
  createdAt: Date
): DocumentParseRunRecord {
  return {
    chunkCount: input.chunkCount ?? 0,
    completedAt: input.completedAt ?? null,
    createdAt: input.createdAt ?? createdAt,
    documentId: input.documentId,
    documentVersionId: input.documentVersionId,
    errorMessage: input.errorMessage ?? null,
    failedAt: input.failedAt ?? null,
    id: input.id,
    organizationId: input.organizationId,
    parserType: input.parserType,
    startedAt: input.startedAt ?? null,
    status: input.status ?? "pending",
    updatedAt: input.updatedAt ?? createdAt,
  }
}

function createDocumentChunkRecord(
  input: CreateDocumentChunkRecordInput,
  createdAt: Date
): DocumentChunkRecord {
  return {
    chunkIndex: input.chunkIndex,
    contentHash: input.contentHash ?? null,
    contentText: input.contentText,
    createdAt: input.createdAt ?? createdAt,
    documentId: input.documentId,
    documentParseRunId: input.documentParseRunId,
    documentVersionId: input.documentVersionId,
    id: input.id,
    organizationId: input.organizationId,
    tokenCount: input.tokenCount ?? null,
  }
}

function createDocumentSourceSpanRecord(
  input: CreateDocumentSourceSpanRecordInput,
  createdAt: Date
): DocumentSourceSpanRecord {
  return {
    createdAt: input.createdAt ?? createdAt,
    documentChunkId: input.documentChunkId,
    documentId: input.documentId,
    documentVersionId: input.documentVersionId,
    endOffset: input.endOffset ?? null,
    id: input.id,
    organizationId: input.organizationId,
    pageNumber: input.pageNumber ?? null,
    spanKind: input.spanKind,
    startOffset: input.startOffset ?? null,
  }
}

function updateDocumentParseRunRecord(
  existing: DocumentParseRunRecord,
  input: UpdateDocumentParseRunRecordInput
): DocumentParseRunRecord {
  return {
    ...existing,
    chunkCount: input.values.chunkCount ?? existing.chunkCount,
    completedAt:
      input.values.completedAt === undefined ? existing.completedAt : input.values.completedAt,
    errorMessage:
      input.values.errorMessage === undefined ? existing.errorMessage : input.values.errorMessage,
    failedAt: input.values.failedAt === undefined ? existing.failedAt : input.values.failedAt,
    startedAt: input.values.startedAt === undefined ? existing.startedAt : input.values.startedAt,
    status: input.values.status,
    updatedAt: input.values.updatedAt ?? existing.updatedAt,
  }
}

function matchesDocumentInput(record: DocumentRecord, input: ListDocumentRecordsInput): boolean {
  return record.organizationId === input.organizationId
}

function matchesVersionInput(
  record: DocumentVersionRecord,
  input: ListDocumentVersionRecordsInput
): boolean {
  return record.organizationId === input.organizationId && record.documentId === input.documentId
}

function getNextDocumentVersionNumber(versions: readonly DocumentVersionRecord[]): number {
  return Math.max(0, ...versions.map((version) => version.versionNumber)) + 1
}

function matchesChunkInput(
  record: DocumentChunkRecord,
  input: ListDocumentChunkRecordsInput
): boolean {
  if (record.organizationId !== input.organizationId) {
    return false
  }

  if (
    input.documentVersionId !== undefined &&
    input.documentVersionId.length > 0 &&
    record.documentVersionId !== input.documentVersionId
  ) {
    return false
  }

  if (
    input.parseRunId !== undefined &&
    input.parseRunId.length > 0 &&
    record.documentParseRunId !== input.parseRunId
  ) {
    return false
  }

  return true
}

function matchesSourceSpanInput(
  record: DocumentSourceSpanRecord,
  input: ListDocumentSourceSpanRecordsInput
): boolean {
  if (record.organizationId !== input.organizationId) {
    return false
  }

  if (
    input.documentVersionId !== undefined &&
    input.documentVersionId.length > 0 &&
    record.documentVersionId !== input.documentVersionId
  ) {
    return false
  }

  if (
    input.chunkId !== undefined &&
    input.chunkId.length > 0 &&
    record.documentChunkId !== input.chunkId
  ) {
    return false
  }

  return true
}

function sortDocumentsDescending(left: DocumentRecord, right: DocumentRecord): number {
  const createdAtDifference = right.createdAt.getTime() - left.createdAt.getTime()

  if (createdAtDifference !== 0) {
    return createdAtDifference
  }

  const updatedAtDifference = right.updatedAt.getTime() - left.updatedAt.getTime()

  if (updatedAtDifference !== 0) {
    return updatedAtDifference
  }

  return compareRepositoryIds(right.id, left.id)
}

function sortVersionsAscending(left: DocumentVersionRecord, right: DocumentVersionRecord): number {
  const versionNumberDifference = left.versionNumber - right.versionNumber

  if (versionNumberDifference !== 0) {
    return versionNumberDifference
  }

  const createdAtDifference = left.createdAt.getTime() - right.createdAt.getTime()

  if (createdAtDifference !== 0) {
    return createdAtDifference
  }

  return compareRepositoryIds(left.id, right.id)
}

function sortChunksAscending(left: DocumentChunkRecord, right: DocumentChunkRecord): number {
  const chunkIndexDifference = left.chunkIndex - right.chunkIndex

  if (chunkIndexDifference !== 0) {
    return chunkIndexDifference
  }

  const createdAtDifference = left.createdAt.getTime() - right.createdAt.getTime()

  if (createdAtDifference !== 0) {
    return createdAtDifference
  }

  return compareRepositoryIds(left.id, right.id)
}

function sortSourceSpansAscending(
  left: DocumentSourceSpanRecord,
  right: DocumentSourceSpanRecord
): number {
  const createdAtDifference = left.createdAt.getTime() - right.createdAt.getTime()

  if (createdAtDifference !== 0) {
    return createdAtDifference
  }

  return compareRepositoryIds(left.id, right.id)
}
