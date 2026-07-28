import { and, asc, desc, eq, isNull } from "drizzle-orm"
import { Effect } from "effect"

import { isPostgresError, POSTGRES_SQLSTATE } from "@repo/db/postgres-errors"
import { evidenceCitation, evidenceClaim, workspace } from "@repo/db/schema"
import { createDocumentsCitationSourceReader } from "@repo/documents/citation-source"

import { EvidenceCitationConflictError, EvidenceRepositoryError } from "../errors.js"
import { postgresCText } from "../repository-ordering.js"
import type {
  CreateEvidenceCitationRecordInput,
  CreateEvidenceClaimRecordInput,
  EvidenceCitationWriteError,
  EvidenceDatabase,
  EvidenceRepository,
  GetEvidenceCitationBySourceRecordInput,
  GetEvidenceCitationRecordInput,
  GetEvidenceCitationSourceRecordInput,
  GetEvidenceClaimRecordInput,
  ListEvidenceCitationRecordsInput,
  ListEvidenceClaimRecordsInput,
  UpdateEvidenceClaimSupportStatusRecordInput,
} from "./types.js"

export function createDrizzleEvidenceRepository(database: EvidenceDatabase): EvidenceRepository {
  const documentsCitationSourceReader = createDocumentsCitationSourceReader(database)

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
          .orderBy(
            desc(evidenceClaim.createdAt),
            desc(evidenceClaim.updatedAt),
            desc(postgresCText(evidenceClaim.id))
          )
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
                typeof input.documentSourceSpanId === "string" &&
                  input.documentSourceSpanId.length > 0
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
          .orderBy(asc(evidenceCitation.createdAt), asc(postgresCText(evidenceCitation.id)))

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
      return yield* documentsCitationSourceReader.getDocumentCitationSourceEffect(input).pipe(
        Effect.mapError(
          (cause) =>
            new EvidenceRepositoryError({
              cause,
              operation: "getEvidenceCitationSource",
            })
        )
      )
    }
  )

  return {
    createEvidenceCitationEffect,
    createEvidenceClaimEffect,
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

  if (input.sourceResourceType !== undefined && input.sourceResourceType.length > 0) {
    conditions.push(eq(evidenceClaim.sourceResourceType, input.sourceResourceType))
  }

  if (input.sourceResourceId !== undefined && input.sourceResourceId.length > 0) {
    conditions.push(eq(evidenceClaim.sourceResourceId, input.sourceResourceId))
  }

  if (input.supportStatus) {
    conditions.push(eq(evidenceClaim.supportStatus, input.supportStatus))
  }

  return conditions
}

function createOptionalEvidenceClaimWorkspaceCondition(input: { readonly workspaceId?: string }) {
  if (input.workspaceId === undefined || input.workspaceId.length === 0) {
    return []
  }

  return [eq(evidenceClaim.workspaceId, input.workspaceId)]
}

function createOptionalEvidenceCitationWorkspaceCondition(input: {
  readonly workspaceId?: string
}) {
  if (input.workspaceId === undefined || input.workspaceId.length === 0) {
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

  if (row === undefined) {
    return Effect.fail(
      new EvidenceRepositoryError({
        cause: new Error(args.message),
        operation: args.operation,
      })
    )
  }

  return Effect.succeed(row)
}
