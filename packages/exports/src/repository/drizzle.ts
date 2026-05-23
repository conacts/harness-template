import { and, desc, eq, exists, isNull, type SQL } from "drizzle-orm"
import { Effect } from "effect"

import { exportArtifact, storageObject, workspace } from "@repo/db/schema"
import type { DatabaseRepositoryExecutor } from "@repo/db/transaction"

import { ExportRepositoryError } from "../errors.js"
import type {
  CompleteExportArtifactRecordInput,
  CreateExportArtifactRecordInput,
  ExportsRepository,
  FailExportArtifactRecordInput,
  GetExportArtifactRecordInput,
  ListExportArtifactRecordsInput,
} from "./types.js"

export type ExportsDatabase = Pick<DatabaseRepositoryExecutor, "insert" | "select" | "update">

export function createDrizzleExportsRepository(database: ExportsDatabase): ExportsRepository {
  const createExportArtifactEffect = Effect.fn("exports.repository.createArtifact")(function* (
    input: CreateExportArtifactRecordInput
  ) {
    if (input.workspaceId) {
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
              exists(
                database
                  .select({ id: storageObject.id })
                  .from(storageObject)
                  .where(
                    and(
                      eq(storageObject.id, input.storageObjectId),
                      eq(storageObject.organizationId, input.organizationId),
                      eq(storageObject.status, "available"),
                      eq(storageObject.purpose, "export"),
                      eq(storageObject.byteSize, input.byteSize),
                      eq(storageObject.checksumSha256, input.checksumSha256)
                    )
                  )
              )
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
  )(function* (input) {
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
          .orderBy(desc(exportArtifact.createdAt), desc(exportArtifact.updatedAt))
          .limit(input.limit),
      catch: (cause) =>
        new ExportRepositoryError({
          cause,
          operation: "listExportArtifacts",
        }),
    })
  })

  return {
    completeExportArtifactEffect,
    createExportArtifactEffect,
    exportWorkspaceBelongsToOrganizationEffect,
    failExportArtifactEffect,
    getExportArtifactEffect,
    listExportArtifactsEffect,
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

  if (record) {
    return Effect.succeed(record)
  }

  return Effect.fail(
    new ExportRepositoryError({
      cause: new Error(input.message),
      operation: input.operation,
    })
  )
}
