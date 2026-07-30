import { and, asc, desc, eq, inArray, isNull, lte, or, sql, type SQL } from "drizzle-orm"
import { Effect } from "effect"

import { exportArtifact, exportStorageCleanupRequest, workspace } from "@repo/db/schema"
import type { DatabaseRepositoryExecutor } from "@repo/db/transaction"
import { createExportCompletionStorageObjectEligibilityPredicate } from "@repo/storage/core"

import { ExportRepositoryError } from "../errors.js"
import { postgresCText } from "../repository-ordering.js"
import type {
  CompleteExportArtifactRecordInput,
  CreateExportStorageCleanupRequestInput,
  CreateExportArtifactRecordInput,
  ExportsRepository,
  FailExportArtifactRecordInput,
  GetExportStorageCleanupRequestInput,
  GetExportArtifactRecordInput,
  ListReadyExportStorageCleanupRequestsInput,
  ListExportArtifactRecordsInput,
  MarkExportStorageCleanupRequestCompletedInput,
  MarkExportStorageCleanupRequestRetryableInput,
  ExportWorkspaceOwnershipInput,
} from "./types.js"

export type ExportsDatabase = Pick<DatabaseRepositoryExecutor, "insert" | "select" | "update">

export function createDrizzleExportsRepository(database: ExportsDatabase): ExportsRepository {
  const createExportArtifactEffect = Effect.fn("exports.repository.createArtifact")(function* (
    input: CreateExportArtifactRecordInput
  ) {
    if (typeof input.workspaceId === "string" && input.workspaceId.length > 0) {
      const workspaceBelongsToOrganization = yield* exportWorkspaceBelongsToOrganizationEffect({
        organizationId: input.organizationId,
        workspaceId: input.workspaceId,
      })

      if (!workspaceBelongsToOrganization) {
        return yield* Effect.fail(
          new ExportRepositoryError({
            cause: new Error(
              `Workspace ${input.workspaceId} does not belong to organization ${input.organizationId}.`
            ),
            operation: "createExportArtifact",
          })
        )
      }
    }

    const rows = yield* Effect.tryPromise({
      try: () => database.insert(exportArtifact).values(input).returning(),
      catch: (cause) =>
        new ExportRepositoryError({
          cause,
          operation: "createExportArtifact",
        }),
    })

    return yield* requireSingleRecord(rows, {
      message: "Export artifact insert did not return a row.",
      operation: "createExportArtifact",
    })
  })

  const completeExportArtifactEffect = Effect.fn("exports.repository.completeArtifact")(function* (
    input: CompleteExportArtifactRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .update(exportArtifact)
          .set({
            byteSize: input.byteSize,
            checksumSha256: input.checksumSha256,
            completedAt: input.completedAt,
            errorCode: null,
            errorMessage: null,
            failedAt: null,
            status: "completed",
            storageObjectId: input.storageObjectId,
            updatedAt: input.updatedAt,
          })
          .where(
            and(
              eq(exportArtifact.id, input.exportArtifactId),
              eq(exportArtifact.organizationId, input.organizationId),
              eq(exportArtifact.status, "pending"),
              createExportCompletionStorageObjectEligibilityPredicate(database, {
                byteSize: input.byteSize,
                checksumSha256: input.checksumSha256,
                organizationId: input.organizationId,
                storageObjectId: input.storageObjectId,
              })
            )
          )
          .returning(),
      catch: (cause) =>
        new ExportRepositoryError({
          cause,
          operation: "completeExportArtifact",
        }),
    })

    return rows[0] ?? null
  })

  const failExportArtifactEffect = Effect.fn("exports.repository.failArtifact")(function* (
    input: FailExportArtifactRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .update(exportArtifact)
          .set({
            completedAt: null,
            errorCode: input.errorCode ?? null,
            errorMessage: input.errorMessage,
            failedAt: input.failedAt,
            status: "failed",
            storageObjectId: null,
            updatedAt: input.updatedAt,
          })
          .where(
            and(
              eq(exportArtifact.id, input.exportArtifactId),
              eq(exportArtifact.organizationId, input.organizationId),
              eq(exportArtifact.status, "pending")
            )
          )
          .returning(),
      catch: (cause) =>
        new ExportRepositoryError({
          cause,
          operation: "failExportArtifact",
        }),
    })

    return rows[0] ?? null
  })

  const exportWorkspaceBelongsToOrganizationEffect = Effect.fn(
    "exports.repository.workspaceBelongsToOrganization"
  )(function* (input: ExportWorkspaceOwnershipInput) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select({ id: workspace.id })
          .from(workspace)
          .where(
            and(
              eq(workspace.id, input.workspaceId),
              eq(workspace.organizationId, input.organizationId)
            )
          )
          .limit(1),
      catch: (cause) =>
        new ExportRepositoryError({
          cause,
          operation: "exportWorkspaceBelongsToOrganization",
        }),
    })

    return rows.length > 0
  })

  const getExportArtifactEffect = Effect.fn("exports.repository.getArtifact")(function* (
    input: GetExportArtifactRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(exportArtifact)
          .where(
            and(
              eq(exportArtifact.id, input.exportArtifactId),
              eq(exportArtifact.organizationId, input.organizationId)
            )
          )
          .limit(1),
      catch: (cause) =>
        new ExportRepositoryError({
          cause,
          operation: "getExportArtifact",
        }),
    })

    return rows[0] ?? null
  })

  const listExportArtifactsEffect = Effect.fn("exports.repository.listArtifacts")(function* (
    input: ListExportArtifactRecordsInput
  ) {
    const conditions: SQL[] = [eq(exportArtifact.organizationId, input.organizationId)]

    if (input.workspaceId !== undefined) {
      conditions.push(
        input.workspaceId === null
          ? isNull(exportArtifact.workspaceId)
          : eq(exportArtifact.workspaceId, input.workspaceId)
      )
    }

    return yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(exportArtifact)
          .where(and(...conditions))
          .orderBy(
            desc(exportArtifact.createdAt),
            desc(exportArtifact.updatedAt),
            desc(postgresCText(exportArtifact.id))
          )
          .limit(input.limit),
      catch: (cause) =>
        new ExportRepositoryError({
          cause,
          operation: "listExportArtifacts",
        }),
    })
  })

  const createExportStorageCleanupRequestEffect = Effect.fn(
    "exports.repository.createStorageCleanupRequest"
  )(function* (input: CreateExportStorageCleanupRequestInput) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .insert(exportStorageCleanupRequest)
          .values(input)
          .onConflictDoNothing({
            target: exportStorageCleanupRequest.idempotencyKey,
          })
          .returning(),
      catch: (cause) =>
        new ExportRepositoryError({
          cause,
          operation: "createExportStorageCleanupRequest",
        }),
    })

    if (rows[0]) {
      return rows[0]
    }

    const existingRows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(exportStorageCleanupRequest)
          .where(eq(exportStorageCleanupRequest.idempotencyKey, input.idempotencyKey))
          .limit(1),
      catch: (cause) =>
        new ExportRepositoryError({
          cause,
          operation: "findExportStorageCleanupRequestByIdempotencyKey",
        }),
    })

    return yield* requireSingleRecord(existingRows, {
      message: "Export storage cleanup request insert did not return a row.",
      operation: "createExportStorageCleanupRequest",
    })
  })

  const getExportStorageCleanupRequestEffect = Effect.fn(
    "exports.repository.getStorageCleanupRequest"
  )(function* (input: GetExportStorageCleanupRequestInput) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(exportStorageCleanupRequest)
          .where(eq(exportStorageCleanupRequest.id, input.cleanupRequestId))
          .limit(1),
      catch: (cause) =>
        new ExportRepositoryError({
          cause,
          operation: "getExportStorageCleanupRequest",
        }),
    })

    return rows[0] ?? null
  })

  const listReadyExportStorageCleanupRequestsEffect = Effect.fn(
    "exports.repository.listReadyStorageCleanupRequests"
  )(function* (input: ListReadyExportStorageCleanupRequestsInput = {}) {
    const now = input.now ?? new Date()

    return yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(exportStorageCleanupRequest)
          .where(
            and(
              inArray(exportStorageCleanupRequest.status, ["pending", "retryable"]),
              or(
                isNull(exportStorageCleanupRequest.nextAttemptAt),
                lte(exportStorageCleanupRequest.nextAttemptAt, now)
              )
            )
          )
          .orderBy(
            asc(exportStorageCleanupRequest.createdAt),
            asc(postgresCText(exportStorageCleanupRequest.id))
          )
          .limit(input.limit ?? 25),
      catch: (cause) =>
        new ExportRepositoryError({
          cause,
          operation: "listReadyExportStorageCleanupRequests",
        }),
    })
  })

  const markExportStorageCleanupRequestCompletedEffect = Effect.fn(
    "exports.repository.markStorageCleanupRequestCompleted"
  )(function* (input: MarkExportStorageCleanupRequestCompletedInput) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .update(exportStorageCleanupRequest)
          .set({
            completedAt: input.completedAt,
            lastErrorMessage: null,
            nextAttemptAt: null,
            status: "completed",
            updatedAt: input.completedAt,
          })
          .where(eq(exportStorageCleanupRequest.id, input.cleanupRequestId))
          .returning(),
      catch: (cause) =>
        new ExportRepositoryError({
          cause,
          operation: "markExportStorageCleanupRequestCompleted",
        }),
    })

    return rows[0] ?? null
  })

  const markExportStorageCleanupRequestRetryableEffect = Effect.fn(
    "exports.repository.markStorageCleanupRequestRetryable"
  )(function* (input: MarkExportStorageCleanupRequestRetryableInput) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .update(exportStorageCleanupRequest)
          .set({
            attemptCount: sql`${exportStorageCleanupRequest.attemptCount} + 1`,
            lastErrorMessage: input.errorMessage,
            nextAttemptAt: input.nextAttemptAt,
            status: "retryable",
            updatedAt: input.nextAttemptAt,
          })
          .where(eq(exportStorageCleanupRequest.id, input.cleanupRequestId))
          .returning(),
      catch: (cause) =>
        new ExportRepositoryError({
          cause,
          operation: "markExportStorageCleanupRequestRetryable",
        }),
    })

    return rows[0] ?? null
  })

  return {
    completeExportArtifactEffect,
    createExportArtifactEffect,
    createExportStorageCleanupRequestEffect,
    exportWorkspaceBelongsToOrganizationEffect,
    failExportArtifactEffect,
    getExportArtifactEffect,
    getExportStorageCleanupRequestEffect,
    listReadyExportStorageCleanupRequestsEffect,
    listExportArtifactsEffect,
    markExportStorageCleanupRequestCompletedEffect,
    markExportStorageCleanupRequestRetryableEffect,
  }
}

function requireSingleRecord<T>(
  rows: readonly T[],
  input: {
    readonly message: string
    readonly operation: string
  }
): Effect.Effect<T, ExportRepositoryError> {
  const record = rows[0]

  if (record !== undefined) {
    return Effect.succeed(record)
  }

  return Effect.fail(
    new ExportRepositoryError({
      cause: new Error(input.message),
      operation: input.operation,
    })
  )
}
