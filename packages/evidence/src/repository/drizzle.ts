import { and, asc, desc, eq, isNull } from "drizzle-orm"
import { Effect } from "effect"

import { isPostgresError, POSTGRES_SQLSTATE } from "@repo/db/postgres-errors"
import {
  aiGeneration,
  documentChunk,
  documentSourceSpan,
  evidenceCitation,
  evidenceClaim,
  workspace,
} from "@repo/db/schema"

import { EvidenceCitationConflictError, EvidenceRepositoryError } from "../errors.js"
import type {
  EvidenceCitationWriteError,
  EvidenceCitationSourceRecord,
  EvidenceDatabase,
  EvidenceRepository,
  ListEvidenceClaimRecordsInput,
} from "./types.js"
import type {
  CreateEvidenceCitationRecordInput,
  GetEvidenceCitationRecordInput,
  CreateEvidenceClaimRecordInput,
  GetEvidenceCitationBySourceRecordInput,
  GetEvidenceCitationSourceRecordInput,
  GetEvidenceClaimRecordInput,
  ListEvidenceCitationRecordsInput,
  UpdateEvidenceClaimSupportStatusRecordInput,
} from "./types.js"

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
              eq(evidenceClaim.organizationId, input.organizationId),
              ...createOptionalEvidenceClaimWorkspaceCondition(input)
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

  const evidenceWorkspaceBelongsToOrganizationEffect = Effect.fn(
    "evidence.repository.workspaceBelongsToOrganization"
  )(function* (input: { readonly id: string; readonly organizationId: string }) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select({ id: workspace.id })
          .from(workspace)
          .where(
            and(eq(workspace.id, input.id), eq(workspace.organizationId, input.organizationId))
          )
          .limit(1),
      catch: (cause) =>
        new EvidenceRepositoryError({
          cause,
          operation: "evidenceWorkspaceBelongsToOrganization",
        }),
    })

    return rows.length > 0
  })

  const evidenceAiGenerationBelongsToOrganizationEffect = Effect.fn(
    "evidence.repository.aiGenerationBelongsToOrganization"
  )(function* (input: { readonly id: string; readonly organizationId: string }) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select({ id: aiGeneration.id })
          .from(aiGeneration)
          .where(
            and(
              eq(aiGeneration.id, input.id),
              eq(aiGeneration.organizationId, input.organizationId)
            )
          )
          .limit(1),
      catch: (cause) =>
        new EvidenceRepositoryError({
          cause,
          operation: "evidenceAiGenerationBelongsToOrganization",
        }),
    })

    return rows.length > 0
  })

  const createEvidenceCitationEffect = Effect.fn("evidence.repository.createCitation")(function* (
    input: CreateEvidenceCitationRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () => database.insert(evidenceCitation).values(input).returning(),
      catch: (cause) =>
        createEvidenceCitationWriteError(cause, {
          documentChunkId: input.documentChunkId,
          documentSourceSpanId: input.documentSourceSpanId ?? null,
          evidenceClaimId: input.evidenceClaimId,
          operation: "createEvidenceCitation",
          relation: input.relation,
        }),
    })

    return yield* requireSingleRecord(rows, {
      message: "Evidence citation insert did not return a row.",
      operation: "createEvidenceCitation",
    })
  })

  const getEvidenceCitationBySourceEffect = Effect.fn("evidence.repository.getCitationBySource")(
    function* (input: GetEvidenceCitationBySourceRecordInput) {
      const rows = yield* Effect.tryPromise({
        try: () =>
          database
            .select()
            .from(evidenceCitation)
            .where(
              and(
                eq(evidenceCitation.evidenceClaimId, input.evidenceClaimId),
                eq(evidenceCitation.organizationId, input.organizationId),
                eq(evidenceCitation.documentChunkId, input.documentChunkId),
                input.documentSourceSpanId
                  ? eq(evidenceCitation.documentSourceSpanId, input.documentSourceSpanId)
                  : isNull(evidenceCitation.documentSourceSpanId),
                eq(evidenceCitation.relation, input.relation)
              )
            )
            .limit(1),
        catch: (cause) =>
          new EvidenceRepositoryError({
            cause,
            operation: "getEvidenceCitationBySource",
          }),
      })

      return rows[0] ?? null
    }
  )

  const getEvidenceCitationEffect = Effect.fn("evidence.repository.getCitation")(function* (
    input: GetEvidenceCitationRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(evidenceCitation)
          .where(
            and(
              eq(evidenceCitation.id, input.evidenceCitationId),
              eq(evidenceCitation.organizationId, input.organizationId),
              ...createOptionalEvidenceCitationWorkspaceCondition(input)
            )
          )
          .limit(1),
      catch: (cause) =>
        new EvidenceRepositoryError({
          cause,
          operation: "getEvidenceCitation",
        }),
    })

    return rows[0] ?? null
  })

  const listEvidenceCitationsEffect = Effect.fn("evidence.repository.listCitations")(function* (
    input: ListEvidenceCitationRecordsInput
  ) {
    return yield* Effect.tryPromise({
      try: async () => {
        const query = database
          .select()
          .from(evidenceCitation)
          .where(
            and(
              eq(evidenceCitation.evidenceClaimId, input.evidenceClaimId),
              eq(evidenceCitation.organizationId, input.organizationId)
            )
          )
          .orderBy(asc(evidenceCitation.createdAt))

        if (input.limit !== undefined) {
          return query.limit(input.limit)
        }

        return query
      },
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
    evidenceAiGenerationBelongsToOrganizationEffect,
    evidenceWorkspaceBelongsToOrganizationEffect,
    getEvidenceCitationBySourceEffect,
    getEvidenceCitationEffect,
    getEvidenceCitationSourceEffect,
    getEvidenceClaimEffect,
    listEvidenceCitationsEffect,
    listEvidenceClaimsEffect,
    updateEvidenceClaimSupportStatusEffect,
  }
}

function createEvidenceCitationWriteError(
  cause: unknown,
  args: {
    readonly documentChunkId: string
    readonly documentSourceSpanId: string | null
    readonly evidenceClaimId: string
    readonly operation: string
    readonly relation: string
  }
): EvidenceCitationWriteError {
  if (
    isPostgresError(
      cause,
      POSTGRES_SQLSTATE.uniqueViolation,
      "evidence_citation_claim_source_relation_unique"
    ) ||
    isPostgresError(
      cause,
      POSTGRES_SQLSTATE.uniqueViolation,
      "evidence_citation_claim_chunk_relation_null_span_unique"
    ) ||
    isPostgresError(
      cause,
      POSTGRES_SQLSTATE.uniqueViolation,
      "evidence_citation_claim_chunk_span_relation_unique"
    )
  ) {
    return new EvidenceCitationConflictError(args)
  }

  return new EvidenceRepositoryError({
    cause,
    operation: args.operation,
  })
}

function createEvidenceClaimConditions(input: ListEvidenceClaimRecordsInput) {
  const conditions = [eq(evidenceClaim.organizationId, input.organizationId)]

  conditions.push(...createOptionalEvidenceClaimWorkspaceCondition(input))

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

function createOptionalEvidenceClaimWorkspaceCondition(input: { readonly workspaceId?: string }) {
  if (!input.workspaceId) {
    return []
  }

  return [eq(evidenceClaim.workspaceId, input.workspaceId)]
}

function createOptionalEvidenceCitationWorkspaceCondition(input: {
  readonly workspaceId?: string
}) {
  if (!input.workspaceId) {
    return []
  }

  return [eq(evidenceCitation.workspaceId, input.workspaceId)]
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
