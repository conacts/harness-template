import { and, eq } from "drizzle-orm"
import { Effect } from "effect"

import { connectorSyncJob } from "@repo/db/schema"

import { ConnectorsRepositoryError } from "../../errors.js"
import type {
  ConnectorsDatabase,
  ConnectorsRepository,
  CreateConnectorSyncJobRecordInput,
  GetConnectorSyncJobRecordInput,
  UpdateConnectorSyncJobCompletedRecordInput,
  UpdateConnectorSyncJobFailedRecordInput,
} from "../types.js"
import { requireSingleRecord } from "./shared.js"

export function createDrizzleConnectorSyncJobRepository(
  database: ConnectorsDatabase
): Pick<
  ConnectorsRepository,
  | "createConnectorSyncJobEffect"
  | "getConnectorSyncJobEffect"
  | "updateConnectorSyncJobCompletedEffect"
  | "updateConnectorSyncJobFailedEffect"
> {
  const createConnectorSyncJobEffect = Effect.fn("connectors.repository.createSyncJob")(function* (
    input: CreateConnectorSyncJobRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () => database.insert(connectorSyncJob).values(input).returning(),
      catch: (cause) =>
        new ConnectorsRepositoryError({
          cause,
          operation: "createConnectorSyncJob",
        }),
    })

    return yield* requireSingleRecord(rows, {
      message: "Connector sync job insert did not return a row.",
      operation: "createConnectorSyncJob",
    })
  })

  const getConnectorSyncJobEffect = Effect.fn("connectors.repository.getSyncJob")(function* (
    input: GetConnectorSyncJobRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(connectorSyncJob)
          .where(
            and(
              eq(connectorSyncJob.id, input.syncJobId),
              eq(connectorSyncJob.organizationId, input.organizationId)
            )
          )
          .limit(1),
      catch: (cause) =>
        new ConnectorsRepositoryError({
          cause,
          operation: "getConnectorSyncJob",
        }),
    })

    return rows[0] ?? null
  })

  const updateConnectorSyncJobCompletedEffect = Effect.fn(
    "connectors.repository.updateSyncJobCompleted"
  )(function* (input: UpdateConnectorSyncJobCompletedRecordInput) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .update(connectorSyncJob)
          .set({
            artifactCount: input.values.artifactCount,
            completedAt: input.values.completedAt,
            metadataJson: input.values.metadataJson,
            resourceCount: input.values.resourceCount,
            status: input.values.status,
            updatedAt: input.values.updatedAt,
          })
          .where(
            and(
              eq(connectorSyncJob.id, input.syncJobId),
              eq(connectorSyncJob.organizationId, input.organizationId),
              eq(connectorSyncJob.status, "running")
            )
          )
          .returning(),
      catch: (cause) =>
        new ConnectorsRepositoryError({
          cause,
          operation: "updateConnectorSyncJobCompleted",
        }),
    })

    return rows[0] ?? null
  })

  const updateConnectorSyncJobFailedEffect = Effect.fn("connectors.repository.updateSyncJobFailed")(
    function* (input: UpdateConnectorSyncJobFailedRecordInput) {
      const rows = yield* Effect.tryPromise({
        try: () =>
          database
            .update(connectorSyncJob)
            .set({
              errorCode: input.values.errorCode,
              errorMessage: input.values.errorMessage,
              failedAt: input.values.failedAt,
              metadataJson: input.values.metadataJson,
              status: input.values.status,
              updatedAt: input.values.updatedAt,
            })
            .where(
              and(
                eq(connectorSyncJob.id, input.syncJobId),
                eq(connectorSyncJob.organizationId, input.organizationId),
                eq(connectorSyncJob.status, "running")
              )
            )
            .returning(),
        catch: (cause) =>
          new ConnectorsRepositoryError({
            cause,
            operation: "updateConnectorSyncJobFailed",
          }),
      })

      return rows[0] ?? null
    }
  )

  return {
    createConnectorSyncJobEffect,
    getConnectorSyncJobEffect,
    updateConnectorSyncJobCompletedEffect,
    updateConnectorSyncJobFailedEffect,
  }
}
