import { and, eq, isNotNull, isNull, sql } from "drizzle-orm"
import { Effect } from "effect"

import { documentChunk, documentSourceSpan } from "@repo/db/schema"
import type { DatabaseRepositoryExecutor } from "@repo/db/transaction"

import { DocumentsRepositoryError } from "./errors.js"

export type DocumentCitationSourceInput = {
  readonly documentChunkId: string
  readonly documentId: string
  readonly documentSourceSpanId?: string | null
  readonly documentVersionId: string
  readonly organizationId: string
}

export type DocumentCitationSourceRecord = {
  readonly documentChunkId: string
  readonly documentId: string
  readonly documentSourceSpanId: string | null
  readonly documentVersionId: string
  readonly organizationId: string
}

export type DocumentsCitationSourceDatabase = Pick<DatabaseRepositoryExecutor, "select">

export type DocumentsCitationSourceReader = {
  readonly getDocumentCitationSourceEffect: (
    input: DocumentCitationSourceInput
  ) => Effect.Effect<DocumentCitationSourceRecord | null, DocumentsRepositoryError>
}

/**
 * Builds the Documents-owned key-only query for a citeable source relationship.
 *
 * Consumers may supply a transaction executor so validation and the consuming
 * lifecycle write share one transaction without moving Documents semantics or
 * target-content reads into the consumer.
 */
export function createDocumentCitationSourceQuery(
  database: DocumentsCitationSourceDatabase,
  input: DocumentCitationSourceInput
) {
  const hasSourceSpan =
    input.documentSourceSpanId !== null && input.documentSourceSpanId !== undefined
  const sourceSpanJoin = hasSourceSpan
    ? and(
        eq(documentSourceSpan.id, input.documentSourceSpanId),
        eq(documentSourceSpan.documentChunkId, documentChunk.id),
        eq(documentSourceSpan.documentId, documentChunk.documentId),
        eq(documentSourceSpan.documentVersionId, documentChunk.documentVersionId),
        eq(documentSourceSpan.organizationId, documentChunk.organizationId)
      )
    : sql<boolean>`false`

  return database
    .select({
      documentChunkId: documentChunk.id,
      documentId: documentChunk.documentId,
      documentSourceSpanId: documentSourceSpan.id,
      documentVersionId: documentChunk.documentVersionId,
      organizationId: documentChunk.organizationId,
    })
    .from(documentChunk)
    .leftJoin(documentSourceSpan, sourceSpanJoin)
    .where(
      and(
        eq(documentChunk.id, input.documentChunkId),
        eq(documentChunk.documentId, input.documentId),
        eq(documentChunk.documentVersionId, input.documentVersionId),
        eq(documentChunk.organizationId, input.organizationId),
        hasSourceSpan ? isNotNull(documentSourceSpan.id) : isNull(documentSourceSpan.id)
      )
    )
    .limit(1)
}

export function createDocumentsCitationSourceReader(
  database: DocumentsCitationSourceDatabase
): DocumentsCitationSourceReader {
  const getDocumentCitationSourceEffect = Effect.fn(
    "documents.citationSource.getDocumentCitationSource"
  )(function* (input: DocumentCitationSourceInput) {
    const rows = yield* Effect.tryPromise({
      try: async () => createDocumentCitationSourceQuery(database, input),
      catch: (cause) =>
        new DocumentsRepositoryError({
          cause,
          operation: "getDocumentCitationSource",
        }),
    })

    return rows[0] ?? null
  })

  return {
    getDocumentCitationSourceEffect,
  }
}
