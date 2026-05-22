import { and, asc, desc, eq, type InferSelectModel } from "drizzle-orm"
import { Effect } from "effect"

import type { db as databaseClient } from "@repo/db/client"
import { documentChunk, documentSourceSpan, evidenceCitation, evidenceClaim } from "@repo/db/schema"

import { EvidenceRepositoryError } from "./errors.js"
import type { EvidenceCitationRelation, EvidenceClaimSupportStatus } from "./evidence.js"

export type EvidenceClaimRecord = InferSelectModel<typeof evidenceClaim>
export type EvidenceCitationRecord = InferSelectModel<typeof evidenceCitation>

export type EvidenceCitationSourceRecord = {
  readonly documentChunkId: string
  readonly documentId: string
  readonly documentSourceSpanId: string | null
  readonly documentVersionId: string
  readonly organizationId: string
}

type EvidenceDatabase = typeof databaseClient

export type CreateEvidenceClaimRecordInput = {
  readonly aiGenerationId?: string | null
  readonly claimKey?: string | null
  readonly claimText: string
  readonly confidenceScore?: number | null
  readonly createdAt?: Date
  readonly createdByUserId?: string | null
  readonly id: string
  readonly organizationId: string
  readonly sourceResourceId?: string | null
  readonly sourceResourceType?: string | null
  readonly supportStatus?: EvidenceClaimSupportStatus
  readonly updatedAt?: Date
  readonly workspaceId?: string | null
}

export type GetEvidenceClaimRecordInput = {
  readonly evidenceClaimId: string
  readonly organizationId: string
}

export type ListEvidenceClaimRecordsInput = {
  readonly limit: number
  readonly organizationId: string
  readonly sourceResourceId?: string
  readonly sourceResourceType?: string
  readonly supportStatus?: EvidenceClaimSupportStatus
  readonly workspaceId?: string
}

export type UpdateEvidenceClaimSupportStatusRecordInput = {
  readonly evidenceClaimId: string
  readonly organizationId: string
  readonly values: {
    readonly confidenceScore?: number | null
    readonly supportStatus: EvidenceClaimSupportStatus
    readonly updatedAt?: Date
  }
}

export type CreateEvidenceCitationRecordInput = {
  readonly aiGenerationId?: string | null
  readonly createdAt?: Date
  readonly documentChunkId: string
  readonly documentId: string
  readonly documentSourceSpanId?: string | null
  readonly documentVersionId: string
  readonly evidenceClaimId: string
  readonly id: string
  readonly organizationId: string
  readonly quoteHash?: string | null
  readonly quoteText?: string | null
  readonly relation: EvidenceCitationRelation
  readonly workspaceId?: string | null
}

export type ListEvidenceCitationRecordsInput = {
  readonly evidenceClaimId: string
  readonly limit: number
  readonly organizationId: string
}

export type GetEvidenceCitationSourceRecordInput = {
  readonly documentChunkId: string
  readonly documentId: string
  readonly documentSourceSpanId?: string | null
  readonly documentVersionId: string
  readonly organizationId: string
}

export type EvidenceRepository = {
  readonly createEvidenceCitationEffect: (
    input: CreateEvidenceCitationRecordInput
  ) => Effect.Effect<EvidenceCitationRecord, EvidenceRepositoryError>
  readonly createEvidenceClaimEffect: (
    input: CreateEvidenceClaimRecordInput
  ) => Effect.Effect<EvidenceClaimRecord, EvidenceRepositoryError>
  readonly getEvidenceCitationSourceEffect: (
    input: GetEvidenceCitationSourceRecordInput
  ) => Effect.Effect<EvidenceCitationSourceRecord | null, EvidenceRepositoryError>
  readonly getEvidenceClaimEffect: (
    input: GetEvidenceClaimRecordInput
  ) => Effect.Effect<EvidenceClaimRecord | null, EvidenceRepositoryError>
  readonly listEvidenceCitationsEffect: (
    input: ListEvidenceCitationRecordsInput
  ) => Effect.Effect<EvidenceCitationRecord[], EvidenceRepositoryError>
  readonly listEvidenceClaimsEffect: (
    input: ListEvidenceClaimRecordsInput
  ) => Effect.Effect<EvidenceClaimRecord[], EvidenceRepositoryError>
  readonly updateEvidenceClaimSupportStatusEffect: (
    input: UpdateEvidenceClaimSupportStatusRecordInput
  ) => Effect.Effect<EvidenceClaimRecord | null, EvidenceRepositoryError>
}

export function createDrizzleEvidenceRepository(database: EvidenceDatabase): EvidenceRepository {
  const createEvidenceClaimEffect = Effect.fn("evidence.repository.createClaim")(function* (
    input: CreateEvidenceClaimRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () => database.insert(evidenceClaim).values(input).returning(),
      catch: (cause) =>
        new EvidenceRepositoryError({
          cause,
          operation: "createEvidenceClaim",
        }),
    })

    return yield* requireSingleRecord(rows, {
      message: "Evidence claim insert did not return a row.",
      operation: "createEvidenceClaim",
    })
  })
  const getEvidenceClaimEffect = Effect.fn("evidence.repository.getClaim")(function* (
    input: GetEvidenceClaimRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(evidenceClaim)
          .where(
            and(
              eq(evidenceClaim.id, input.evidenceClaimId),
              eq(evidenceClaim.organizationId, input.organizationId)
            )
          )
          .limit(1),
      catch: (cause) =>
        new EvidenceRepositoryError({
          cause,
          operation: "getEvidenceClaim",
        }),
    })

    return rows[0] ?? null
  })
  const listEvidenceClaimsEffect = Effect.fn("evidence.repository.listClaims")(function* (
    input: ListEvidenceClaimRecordsInput
  ) {
    return yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(evidenceClaim)
          .where(and(...createEvidenceClaimConditions(input)))
          .orderBy(desc(evidenceClaim.createdAt), desc(evidenceClaim.updatedAt))
          .limit(input.limit),
      catch: (cause) =>
        new EvidenceRepositoryError({
          cause,
          operation: "listEvidenceClaims",
        }),
    })
  })
  const updateEvidenceClaimSupportStatusEffect = Effect.fn(
    "evidence.repository.updateClaimSupportStatus"
  )(function* (input: UpdateEvidenceClaimSupportStatusRecordInput) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .update(evidenceClaim)
          .set(input.values)
          .where(
            and(
              eq(evidenceClaim.id, input.evidenceClaimId),
              eq(evidenceClaim.organizationId, input.organizationId)
            )
          )
          .returning(),
      catch: (cause) =>
        new EvidenceRepositoryError({
          cause,
          operation: "updateEvidenceClaimSupportStatus",
        }),
    })

    return rows[0] ?? null
  })
  const createEvidenceCitationEffect = Effect.fn("evidence.repository.createCitation")(function* (
    input: CreateEvidenceCitationRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () => database.insert(evidenceCitation).values(input).returning(),
      catch: (cause) =>
        new EvidenceRepositoryError({
          cause,
          operation: "createEvidenceCitation",
        }),
    })

    return yield* requireSingleRecord(rows, {
      message: "Evidence citation insert did not return a row.",
      operation: "createEvidenceCitation",
    })
  })
  const listEvidenceCitationsEffect = Effect.fn("evidence.repository.listCitations")(function* (
    input: ListEvidenceCitationRecordsInput
  ) {
    return yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(evidenceCitation)
          .where(
            and(
              eq(evidenceCitation.evidenceClaimId, input.evidenceClaimId),
              eq(evidenceCitation.organizationId, input.organizationId)
            )
          )
          .orderBy(asc(evidenceCitation.createdAt))
          .limit(input.limit),
      catch: (cause) =>
        new EvidenceRepositoryError({
          cause,
          operation: "listEvidenceCitations",
        }),
    })
  })
  const getEvidenceCitationSourceEffect = Effect.fn("evidence.repository.getCitationSource")(
    function* (input: GetEvidenceCitationSourceRecordInput) {
      const chunks = yield* Effect.tryPromise({
        try: () =>
          database
            .select()
            .from(documentChunk)
            .where(
              and(
                eq(documentChunk.id, input.documentChunkId),
                eq(documentChunk.documentId, input.documentId),
                eq(documentChunk.documentVersionId, input.documentVersionId),
                eq(documentChunk.organizationId, input.organizationId)
              )
            )
            .limit(1),
        catch: (cause) =>
          new EvidenceRepositoryError({
            cause,
            operation: "getEvidenceCitationSource.chunk",
          }),
      })
      const chunk = chunks[0]

      if (!chunk) {
        return null
      }

      if (!input.documentSourceSpanId) {
        return {
          documentChunkId: chunk.id,
          documentId: chunk.documentId,
          documentSourceSpanId: null,
          documentVersionId: chunk.documentVersionId,
          organizationId: chunk.organizationId,
        } satisfies EvidenceCitationSourceRecord
      }

      const documentSourceSpanId = input.documentSourceSpanId
      const spans = yield* Effect.tryPromise({
        try: () =>
          database
            .select()
            .from(documentSourceSpan)
            .where(
              and(
                eq(documentSourceSpan.id, documentSourceSpanId),
                eq(documentSourceSpan.documentChunkId, chunk.id),
                eq(documentSourceSpan.documentId, chunk.documentId),
                eq(documentSourceSpan.documentVersionId, chunk.documentVersionId),
                eq(documentSourceSpan.organizationId, chunk.organizationId)
              )
            )
            .limit(1),
        catch: (cause) =>
          new EvidenceRepositoryError({
            cause,
            operation: "getEvidenceCitationSource.sourceSpan",
          }),
      })
      const span = spans[0]

      if (!span) {
        return null
      }

      return {
        documentChunkId: chunk.id,
        documentId: chunk.documentId,
        documentSourceSpanId: span.id,
        documentVersionId: chunk.documentVersionId,
        organizationId: chunk.organizationId,
      } satisfies EvidenceCitationSourceRecord
    }
  )

  return {
    createEvidenceCitationEffect,
    createEvidenceClaimEffect,
    getEvidenceCitationSourceEffect,
    getEvidenceClaimEffect,
    listEvidenceCitationsEffect,
    listEvidenceClaimsEffect,
    updateEvidenceClaimSupportStatusEffect,
  }
}

export const createDefaultEvidenceRepositoryEffect = Effect.fn("evidence.repository.createDefault")(
  function* () {
    const { db } = yield* Effect.tryPromise({
      try: () => import("@repo/db/client"),
      catch: (cause) =>
        new EvidenceRepositoryError({
          cause,
          operation: "createDefaultEvidenceRepository",
        }),
    })

    return createDrizzleEvidenceRepository(db)
  }
)

function createEvidenceClaimConditions(input: ListEvidenceClaimRecordsInput) {
  const conditions = [eq(evidenceClaim.organizationId, input.organizationId)]

  if (input.workspaceId) {
    conditions.push(eq(evidenceClaim.workspaceId, input.workspaceId))
  }

  if (input.sourceResourceType) {
    conditions.push(eq(evidenceClaim.sourceResourceType, input.sourceResourceType))
  }

  if (input.sourceResourceId) {
    conditions.push(eq(evidenceClaim.sourceResourceId, input.sourceResourceId))
  }

  if (input.supportStatus) {
    conditions.push(eq(evidenceClaim.supportStatus, input.supportStatus))
  }

  return conditions
}

function requireSingleRecord<T>(
  rows: readonly T[],
  args: {
    readonly message: string
    readonly operation: string
  }
): Effect.Effect<T, EvidenceRepositoryError> {
  const row = rows[0]

  if (!row) {
    return Effect.fail(
      new EvidenceRepositoryError({
        cause: new Error(args.message),
        operation: args.operation,
      })
    )
  }

  return Effect.succeed(row)
}
