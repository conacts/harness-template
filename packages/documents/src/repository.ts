import { and, asc, desc, eq, type InferSelectModel } from "drizzle-orm"
import { Effect } from "effect"

import {
  document,
  documentChunk,
  documentParseRun,
  documentSourceSpan,
  documentVersion,
} from "@repo/db/schema"
import type { DatabaseRepositoryExecutor, DefaultDatabaseExecutor } from "@repo/db/transaction"

import { DocumentsRepositoryError } from "./errors.js"
import { postgresCText } from "./repository-ordering.js"
import type {
  DocumentParseRunStatus,
  DocumentSourceSpanKind,
  DocumentSourceType,
  DocumentStatus,
  DocumentVersionStatus,
} from "./documents.js"

export type DocumentRecord = InferSelectModel<typeof document>
export type DocumentVersionRecord = InferSelectModel<typeof documentVersion>
export type DocumentParseRunRecord = InferSelectModel<typeof documentParseRun>
export type DocumentChunkRecord = InferSelectModel<typeof documentChunk>
export type DocumentSourceSpanRecord = InferSelectModel<typeof documentSourceSpan>

type DocumentsDatabase = DatabaseRepositoryExecutor | DefaultDatabaseExecutor

export type CreateDocumentRecordInput = {
  readonly createdAt?: Date
  readonly createdByUserId?: string | null
  readonly description?: string | null
  readonly id: string
  readonly organizationId: string
  readonly sourceType: DocumentSourceType
  readonly status?: DocumentStatus
  readonly title: string
  readonly updatedAt?: Date
}

export type GetDocumentRecordInput = {
  readonly documentId: string
  readonly organizationId: string
}

export type GetDocumentVersionRecordInput = {
  readonly documentVersionId: string
  readonly organizationId: string
}

export type GetDocumentParseRunRecordInput = {
  readonly organizationId: string
  readonly parseRunId: string
}

export type ListDocumentRecordsInput = {
  readonly limit: number
  readonly organizationId: string
}

export type CreateDocumentVersionRecordInput = {
  readonly byteSize?: number
  readonly checksumSha256?: string | null
  readonly contentType: string
  readonly createdAt?: Date
  readonly documentId: string
  readonly id: string
  readonly organizationId: string
  readonly originalFilename?: string | null
  readonly sourceType: DocumentSourceType
  readonly status?: DocumentVersionStatus
  readonly storageObjectId?: string | null
  readonly versionNumber: number
}

export type CreateNextDocumentVersionRecordInput = Omit<
  CreateDocumentVersionRecordInput,
  "versionNumber"
>

export type ListDocumentVersionRecordsInput = {
  readonly documentId: string
  readonly organizationId: string
}

export type CreateDocumentParseRunRecordInput = {
  readonly chunkCount?: number
  readonly completedAt?: Date | null
  readonly createdAt?: Date
  readonly documentId: string
  readonly documentVersionId: string
  readonly errorMessage?: string | null
  readonly failedAt?: Date | null
  readonly id: string
  readonly organizationId: string
  readonly parserType: string
  readonly startedAt?: Date | null
  readonly status?: DocumentParseRunStatus
  readonly updatedAt?: Date
}

export type UpdateDocumentParseRunRecordInput = {
  readonly expectedStatus?: DocumentParseRunStatus
  readonly organizationId: string
  readonly parseRunId: string
  readonly values: {
    readonly chunkCount?: number
    readonly completedAt?: Date | null
    readonly errorMessage?: string | null
    readonly failedAt?: Date | null
    readonly startedAt?: Date | null
    readonly status: DocumentParseRunStatus
    readonly updatedAt?: Date
  }
}

export type CreateDocumentChunkRecordInput = {
  readonly contentHash?: string | null
  readonly contentText: string
  readonly createdAt?: Date
  readonly documentId: string
  readonly documentParseRunId: string
  readonly documentVersionId: string
  readonly chunkIndex: number
  readonly id: string
  readonly organizationId: string
  readonly tokenCount?: number | null
}

export type ListDocumentChunkRecordsInput = {
  readonly documentVersionId?: string
  readonly limit: number
  readonly organizationId: string
  readonly parseRunId?: string
}

export type GetDocumentChunkRecordInput = {
  readonly documentChunkId: string
  readonly organizationId: string
}

export type CreateDocumentSourceSpanRecordInput = {
  readonly createdAt?: Date
  readonly documentChunkId: string
  readonly documentId: string
  readonly documentVersionId: string
  readonly endOffset?: number | null
  readonly id: string
  readonly organizationId: string
  readonly pageNumber?: number | null
  readonly spanKind: DocumentSourceSpanKind
  readonly startOffset?: number | null
}

export type ListDocumentSourceSpanRecordsInput = {
  readonly chunkId?: string
  readonly documentVersionId?: string
  readonly limit: number
  readonly organizationId: string
}

export type GetDocumentSourceSpanRecordInput = {
  readonly documentSourceSpanId: string
  readonly organizationId: string
}

export type DocumentsRepository = {
  readonly createDocumentChunkEffect: (
    input: CreateDocumentChunkRecordInput
  ) => Effect.Effect<DocumentChunkRecord, DocumentsRepositoryError>
  readonly createDocumentEffect: (
    input: CreateDocumentRecordInput
  ) => Effect.Effect<DocumentRecord, DocumentsRepositoryError>
  readonly createDocumentParseRunEffect: (
    input: CreateDocumentParseRunRecordInput
  ) => Effect.Effect<DocumentParseRunRecord, DocumentsRepositoryError>
  readonly createDocumentSourceSpanEffect: (
    input: CreateDocumentSourceSpanRecordInput
  ) => Effect.Effect<DocumentSourceSpanRecord, DocumentsRepositoryError>
  readonly createDocumentVersionEffect: (
    input: CreateDocumentVersionRecordInput
  ) => Effect.Effect<DocumentVersionRecord, DocumentsRepositoryError>
  readonly createNextDocumentVersionEffect: (
    input: CreateNextDocumentVersionRecordInput
  ) => Effect.Effect<DocumentVersionRecord, DocumentsRepositoryError>
  readonly getDocumentEffect: (
    input: GetDocumentRecordInput
  ) => Effect.Effect<DocumentRecord | null, DocumentsRepositoryError>
  readonly getDocumentParseRunEffect: (
    input: GetDocumentParseRunRecordInput
  ) => Effect.Effect<DocumentParseRunRecord | null, DocumentsRepositoryError>
  readonly getDocumentVersionEffect: (
    input: GetDocumentVersionRecordInput
  ) => Effect.Effect<DocumentVersionRecord | null, DocumentsRepositoryError>
  readonly getDocumentChunkEffect: (
    input: GetDocumentChunkRecordInput
  ) => Effect.Effect<DocumentChunkRecord | null, DocumentsRepositoryError>
  readonly getDocumentSourceSpanEffect: (
    input: GetDocumentSourceSpanRecordInput
  ) => Effect.Effect<DocumentSourceSpanRecord | null, DocumentsRepositoryError>
  readonly listDocumentChunksEffect: (
    input: ListDocumentChunkRecordsInput
  ) => Effect.Effect<DocumentChunkRecord[], DocumentsRepositoryError>
  readonly listDocumentSourceSpansEffect: (
    input: ListDocumentSourceSpanRecordsInput
  ) => Effect.Effect<DocumentSourceSpanRecord[], DocumentsRepositoryError>
  readonly listDocumentVersionsEffect: (
    input: ListDocumentVersionRecordsInput
  ) => Effect.Effect<DocumentVersionRecord[], DocumentsRepositoryError>
  readonly listDocumentsEffect: (
    input: ListDocumentRecordsInput
  ) => Effect.Effect<DocumentRecord[], DocumentsRepositoryError>
  readonly updateDocumentParseRunEffect: (
    input: UpdateDocumentParseRunRecordInput
  ) => Effect.Effect<DocumentParseRunRecord | null, DocumentsRepositoryError>
}

export function createDrizzleDocumentsRepository(database: DocumentsDatabase): DocumentsRepository {
  const createDocumentEffect = Effect.fn("documents.repository.createDocument")(function* (
    input: CreateDocumentRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () => database.insert(document).values(input).returning(),
      catch: (cause) =>
        new DocumentsRepositoryError({
          cause,
          operation: "createDocument",
        }),
    })

    return yield* requireSingleRecord(rows, {
      message: "Document insert did not return a row.",
      operation: "createDocument",
    })
  })
  const getDocumentEffect = Effect.fn("documents.repository.getDocument")(function* (
    input: GetDocumentRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(document)
          .where(
            and(
              eq(document.id, input.documentId),
              eq(document.organizationId, input.organizationId)
            )
          )
          .limit(1),
      catch: (cause) =>
        new DocumentsRepositoryError({
          cause,
          operation: "getDocument",
        }),
    })

    return rows[0] ?? null
  })
  const listDocumentsEffect = Effect.fn("documents.repository.listDocuments")(function* (
    input: ListDocumentRecordsInput
  ) {
    return yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(document)
          .where(eq(document.organizationId, input.organizationId))
          .orderBy(
            desc(document.createdAt),
            desc(document.updatedAt),
            desc(postgresCText(document.id))
          )
          .limit(input.limit),
      catch: (cause) =>
        new DocumentsRepositoryError({
          cause,
          operation: "listDocuments",
        }),
    })
  })
  const createDocumentVersionEffect = Effect.fn("documents.repository.createVersion")(function* (
    input: CreateDocumentVersionRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () => database.insert(documentVersion).values(input).returning(),
      catch: (cause) =>
        new DocumentsRepositoryError({
          cause,
          operation: "createDocumentVersion",
        }),
    })

    return yield* requireSingleRecord(rows, {
      message: "Document version insert did not return a row.",
      operation: "createDocumentVersion",
    })
  })
  const createNextDocumentVersionEffect = Effect.fn("documents.repository.createNextVersion")(
    function* (input: CreateNextDocumentVersionRecordInput) {
      const rows = yield* Effect.tryPromise({
        try: () => createNextDocumentVersionRows(database, input),
        catch: (cause) =>
          new DocumentsRepositoryError({
            cause,
            operation: "createNextDocumentVersion",
          }),
      })

      return yield* requireSingleRecord(rows, {
        message: "Document version insert did not return a row.",
        operation: "createNextDocumentVersion",
      })
    }
  )
  const listDocumentVersionsEffect = Effect.fn("documents.repository.listVersions")(function* (
    input: ListDocumentVersionRecordsInput
  ) {
    return yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(documentVersion)
          .where(
            and(
              eq(documentVersion.documentId, input.documentId),
              eq(documentVersion.organizationId, input.organizationId)
            )
          )
          .orderBy(
            asc(documentVersion.versionNumber),
            asc(documentVersion.createdAt),
            asc(postgresCText(documentVersion.id))
          ),
      catch: (cause) =>
        new DocumentsRepositoryError({
          cause,
          operation: "listDocumentVersions",
        }),
    })
  })
  const getDocumentVersionEffect = Effect.fn("documents.repository.getVersion")(function* (
    input: GetDocumentVersionRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(documentVersion)
          .where(
            and(
              eq(documentVersion.id, input.documentVersionId),
              eq(documentVersion.organizationId, input.organizationId)
            )
          )
          .limit(1),
      catch: (cause) =>
        new DocumentsRepositoryError({
          cause,
          operation: "getDocumentVersion",
        }),
    })

    return rows[0] ?? null
  })
  const createDocumentParseRunEffect = Effect.fn("documents.repository.createParseRun")(function* (
    input: CreateDocumentParseRunRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () => database.insert(documentParseRun).values(input).returning(),
      catch: (cause) =>
        new DocumentsRepositoryError({
          cause,
          operation: "createDocumentParseRun",
        }),
    })

    return yield* requireSingleRecord(rows, {
      message: "Document parse run insert did not return a row.",
      operation: "createDocumentParseRun",
    })
  })
  const getDocumentParseRunEffect = Effect.fn("documents.repository.getParseRun")(function* (
    input: GetDocumentParseRunRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(documentParseRun)
          .where(
            and(
              eq(documentParseRun.id, input.parseRunId),
              eq(documentParseRun.organizationId, input.organizationId)
            )
          )
          .limit(1),
      catch: (cause) =>
        new DocumentsRepositoryError({
          cause,
          operation: "getDocumentParseRun",
        }),
    })

    return rows[0] ?? null
  })
  const updateDocumentParseRunEffect = Effect.fn("documents.repository.updateParseRun")(function* (
    input: UpdateDocumentParseRunRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .update(documentParseRun)
          .set(input.values)
          .where(and(...createDocumentParseRunUpdateConditions(input)))
          .returning(),
      catch: (cause) =>
        new DocumentsRepositoryError({
          cause,
          operation: "updateDocumentParseRun",
        }),
    })

    return rows[0] ?? null
  })
  const createDocumentChunkEffect = Effect.fn("documents.repository.createChunk")(function* (
    input: CreateDocumentChunkRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () => database.insert(documentChunk).values(input).returning(),
      catch: (cause) =>
        new DocumentsRepositoryError({
          cause,
          operation: "createDocumentChunk",
        }),
    })

    return yield* requireSingleRecord(rows, {
      message: "Document chunk insert did not return a row.",
      operation: "createDocumentChunk",
    })
  })
  const listDocumentChunksEffect = Effect.fn("documents.repository.listChunks")(function* (
    input: ListDocumentChunkRecordsInput
  ) {
    return yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(documentChunk)
          .where(and(...createDocumentChunkConditions(input)))
          .orderBy(
            asc(documentChunk.chunkIndex),
            asc(documentChunk.createdAt),
            asc(postgresCText(documentChunk.id))
          )
          .limit(input.limit),
      catch: (cause) =>
        new DocumentsRepositoryError({
          cause,
          operation: "listDocumentChunks",
        }),
    })
  })
  const getDocumentChunkEffect = Effect.fn("documents.repository.getChunk")(function* (
    input: GetDocumentChunkRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(documentChunk)
          .where(
            and(
              eq(documentChunk.id, input.documentChunkId),
              eq(documentChunk.organizationId, input.organizationId)
            )
          )
          .limit(1),
      catch: (cause) =>
        new DocumentsRepositoryError({
          cause,
          operation: "getDocumentChunk",
        }),
    })

    return rows[0] ?? null
  })
  const createDocumentSourceSpanEffect = Effect.fn("documents.repository.createSourceSpan")(
    function* (input: CreateDocumentSourceSpanRecordInput) {
      const rows = yield* Effect.tryPromise({
        try: () => database.insert(documentSourceSpan).values(input).returning(),
        catch: (cause) =>
          new DocumentsRepositoryError({
            cause,
            operation: "createDocumentSourceSpan",
          }),
      })

      return yield* requireSingleRecord(rows, {
        message: "Document source span insert did not return a row.",
        operation: "createDocumentSourceSpan",
      })
    }
  )
  const listDocumentSourceSpansEffect = Effect.fn("documents.repository.listSourceSpans")(
    function* (input: ListDocumentSourceSpanRecordsInput) {
      return yield* Effect.tryPromise({
        try: () =>
          database
            .select()
            .from(documentSourceSpan)
            .where(and(...createDocumentSourceSpanConditions(input)))
            .orderBy(asc(documentSourceSpan.createdAt), asc(postgresCText(documentSourceSpan.id)))
            .limit(input.limit),
        catch: (cause) =>
          new DocumentsRepositoryError({
            cause,
            operation: "listDocumentSourceSpans",
          }),
      })
    }
  )
  const getDocumentSourceSpanEffect = Effect.fn("documents.repository.getSourceSpan")(function* (
    input: GetDocumentSourceSpanRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(documentSourceSpan)
          .where(
            and(
              eq(documentSourceSpan.id, input.documentSourceSpanId),
              eq(documentSourceSpan.organizationId, input.organizationId)
            )
          )
          .limit(1),
      catch: (cause) =>
        new DocumentsRepositoryError({
          cause,
          operation: "getDocumentSourceSpan",
        }),
    })

    return rows[0] ?? null
  })

  return {
    createDocumentChunkEffect,
    createDocumentEffect,
    createDocumentParseRunEffect,
    createDocumentSourceSpanEffect,
    createDocumentVersionEffect,
    createNextDocumentVersionEffect,
    getDocumentEffect,
    getDocumentChunkEffect,
    getDocumentParseRunEffect,
    getDocumentSourceSpanEffect,
    getDocumentVersionEffect,
    listDocumentChunksEffect,
    listDocumentSourceSpansEffect,
    listDocumentVersionsEffect,
    listDocumentsEffect,
    updateDocumentParseRunEffect,
  }
}

export const createDefaultDocumentsRepositoryEffect = Effect.fn(
  "documents.repository.createDefault"
)(function* () {
  const { db } = yield* Effect.tryPromise({
    try: () => import("@repo/db/client"),
    catch: (cause) =>
      new DocumentsRepositoryError({
        cause,
        operation: "createDefaultDocumentsRepository",
      }),
  })

  return createDrizzleDocumentsRepository(db)
})

function getNextDocumentVersionNumber(latestVersionNumber: number | undefined): number {
  return (latestVersionNumber ?? 0) + 1
}

function createNextDocumentVersionRows(
  database: DocumentsDatabase,
  input: CreateNextDocumentVersionRecordInput
): Promise<DocumentVersionRecord[]> {
  if ("transaction" in database) {
    return database.transaction((transaction) =>
      createNextDocumentVersionRowsWithExecutor(transaction, input)
    )
  }

  return createNextDocumentVersionRowsWithExecutor(database, input)
}

async function createNextDocumentVersionRowsWithExecutor(
  database: DatabaseRepositoryExecutor,
  input: CreateNextDocumentVersionRecordInput
): Promise<DocumentVersionRecord[]> {
  const documentRows = await database
    .select({ id: document.id })
    .from(document)
    .where(
      and(eq(document.id, input.documentId), eq(document.organizationId, input.organizationId))
    )
    .limit(1)
    .for("update")

  if (!documentRows[0]) {
    return []
  }

  const latestVersionRows = await database
    .select({ versionNumber: documentVersion.versionNumber })
    .from(documentVersion)
    .where(
      and(
        eq(documentVersion.documentId, input.documentId),
        eq(documentVersion.organizationId, input.organizationId)
      )
    )
    .orderBy(desc(documentVersion.versionNumber))
    .limit(1)

  return database
    .insert(documentVersion)
    .values({
      ...input,
      versionNumber: getNextDocumentVersionNumber(latestVersionRows[0]?.versionNumber),
    })
    .returning()
}

function createDocumentChunkConditions(input: ListDocumentChunkRecordsInput) {
  const conditions = [eq(documentChunk.organizationId, input.organizationId)]

  if (input.documentVersionId !== undefined && input.documentVersionId.length > 0) {
    conditions.push(eq(documentChunk.documentVersionId, input.documentVersionId))
  }

  if (input.parseRunId !== undefined && input.parseRunId.length > 0) {
    conditions.push(eq(documentChunk.documentParseRunId, input.parseRunId))
  }

  return conditions
}

function createDocumentSourceSpanConditions(input: ListDocumentSourceSpanRecordsInput) {
  const conditions = [eq(documentSourceSpan.organizationId, input.organizationId)]

  if (input.documentVersionId !== undefined && input.documentVersionId.length > 0) {
    conditions.push(eq(documentSourceSpan.documentVersionId, input.documentVersionId))
  }

  if (input.chunkId !== undefined && input.chunkId.length > 0) {
    conditions.push(eq(documentSourceSpan.documentChunkId, input.chunkId))
  }

  return conditions
}

function createDocumentParseRunUpdateConditions(input: UpdateDocumentParseRunRecordInput) {
  const conditions = [
    eq(documentParseRun.id, input.parseRunId),
    eq(documentParseRun.organizationId, input.organizationId),
  ]

  if (input.expectedStatus) {
    conditions.push(eq(documentParseRun.status, input.expectedStatus))
  }

  return conditions
}

function requireSingleRecord<T>(
  rows: readonly T[],
  args: {
    readonly message: string
    readonly operation: string
  }
): Effect.Effect<T, DocumentsRepositoryError> {
  const row = rows[0]

  if (row === undefined) {
    return Effect.fail(
      new DocumentsRepositoryError({
        cause: new Error(args.message),
        operation: args.operation,
      })
    )
  }

  return Effect.succeed(row)
}
