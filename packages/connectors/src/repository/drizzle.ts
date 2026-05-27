import { and, desc, eq, inArray, ne, not } from "drizzle-orm"
import { Effect } from "effect"

import { isPostgresError, POSTGRES_SQLSTATE } from "@repo/db/postgres-errors"
import {
  connectorConnection,
  connectorExternalArtifact,
  connectorExternalResource,
  connectorSyncCursor,
  connectorSyncJob,
} from "@repo/db/schema"

import { ConnectorsConflictError, ConnectorsRepositoryError } from "../errors.js"
import type {
  ConnectorConnectionWriteError,
  ConnectorsDatabase,
  ConnectorsRepository,
  CreateConnectorConnectionRecordInput,
  CreateConnectorExternalArtifactRecordInput,
  CreateConnectorSyncJobRecordInput,
  GetConnectorConnectionRecordInput,
  GetConnectorExternalArtifactRecordInput,
  GetConnectorExternalResourceRecordInput,
  GetConnectorSyncCursorRecordInput,
  GetConnectorSyncJobRecordInput,
  ListConnectorConnectionRecordsInput,
  ListConnectorExternalArtifactRecordsInput,
  ListConnectorExternalResourceRecordsInput,
  MarkMissingConnectorExternalResourcesDeletedRecordInput,
  UpdateConnectorConnectionHealthRecordInput,
  UpdateConnectorSyncJobCompletedRecordInput,
  UpdateConnectorSyncJobFailedRecordInput,
  UpsertConnectorExternalResourceRecordInput,
  UpsertConnectorSyncCursorRecordInput,
} from "./types.js"

export function createDrizzleConnectorsRepository(
  database: ConnectorsDatabase
): ConnectorsRepository {
  const createConnectorConnectionEffect = Effect.fn("connectors.repository.createConnection")(
    function* (input: CreateConnectorConnectionRecordInput) {
      const rows = yield* Effect.tryPromise({
        try: () => database.insert(connectorConnection).values(input).returning(),
        catch: (cause) => createConnectionWriteError(cause),
      })

      return yield* requireSingleRecord(rows, {
        message: "Connector connection insert did not return a row.",
        operation: "createConnectorConnection",
      })
    }
  )

  const getConnectorConnectionEffect = Effect.fn("connectors.repository.getConnection")(function* (
    input: GetConnectorConnectionRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(connectorConnection)
          .where(
            and(
              eq(connectorConnection.id, input.connectionId),
              eq(connectorConnection.organizationId, input.organizationId)
            )
          )
          .limit(1),
      catch: (cause) =>
        new ConnectorsRepositoryError({
          cause,
          operation: "getConnectorConnection",
        }),
    })

    return rows[0] ?? null
  })

  const listConnectorConnectionsEffect = Effect.fn("connectors.repository.listConnections")(
    function* (input: ListConnectorConnectionRecordsInput) {
      return yield* Effect.tryPromise({
        try: () =>
          database
            .select()
            .from(connectorConnection)
            .where(and(...createConnectionConditions(input)))
            .orderBy(desc(connectorConnection.createdAt), desc(connectorConnection.updatedAt))
            .limit(input.limit),
        catch: (cause) =>
          new ConnectorsRepositoryError({
            cause,
            operation: "listConnectorConnections",
          }),
      })
    }
  )

  const updateConnectorConnectionHealthEffect = Effect.fn(
    "connectors.repository.updateConnectionHealth"
  )(function* (input: UpdateConnectorConnectionHealthRecordInput) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .update(connectorConnection)
          .set(input.values)
          .where(
            and(
              eq(connectorConnection.id, input.connectionId),
              eq(connectorConnection.organizationId, input.organizationId)
            )
          )
          .returning(),
      catch: (cause) =>
        new ConnectorsRepositoryError({
          cause,
          operation: "updateConnectorConnectionHealth",
        }),
    })

    return rows[0] ?? null
  })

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

  const upsertConnectorSyncCursorEffect = Effect.fn("connectors.repository.upsertSyncCursor")(
    function* (input: UpsertConnectorSyncCursorRecordInput) {
      const rows = yield* Effect.tryPromise({
        try: () =>
          database
            .insert(connectorSyncCursor)
            .values(input)
            .onConflictDoUpdate({
              set: {
                cursorValueJson: input.cursorValueJson,
                organizationId: input.organizationId,
                providerId: input.providerId,
                updatedAt: input.updatedAt,
              },
              target: [connectorSyncCursor.connectionId, connectorSyncCursor.cursorKey],
            })
            .returning(),
        catch: (cause) =>
          new ConnectorsRepositoryError({
            cause,
            operation: "upsertConnectorSyncCursor",
          }),
      })

      return yield* requireSingleRecord(rows, {
        message: "Connector sync cursor upsert did not return a row.",
        operation: "upsertConnectorSyncCursor",
      })
    }
  )

  const getConnectorSyncCursorEffect = Effect.fn("connectors.repository.getSyncCursor")(function* (
    input: GetConnectorSyncCursorRecordInput
  ) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(connectorSyncCursor)
          .where(
            and(
              eq(connectorSyncCursor.connectionId, input.connectionId),
              eq(connectorSyncCursor.cursorKey, input.cursorKey),
              eq(connectorSyncCursor.organizationId, input.organizationId)
            )
          )
          .limit(1),
      catch: (cause) =>
        new ConnectorsRepositoryError({
          cause,
          operation: "getConnectorSyncCursor",
        }),
    })

    return rows[0] ?? null
  })

  const upsertConnectorExternalResourceEffect = Effect.fn(
    "connectors.repository.upsertExternalResource"
  )(function* (input: UpsertConnectorExternalResourceRecordInput) {
    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .insert(connectorExternalResource)
          .values(input)
          .onConflictDoUpdate({
            set: {
              byteSize: input.byteSize,
              checksumSha256: input.checksumSha256,
              displayName: input.displayName,
              lastSeenAt: input.lastSeenAt,
              metadataJson: input.metadataJson,
              mimeType: input.mimeType,
              organizationId: input.organizationId,
              parentProviderResourceId: input.parentProviderResourceId,
              providerId: input.providerId,
              providerModifiedAt: input.providerModifiedAt,
              providerVersion: input.providerVersion,
              resourceType: input.resourceType,
              status: input.status,
              updatedAt: input.updatedAt,
              webUrl: input.webUrl,
            },
            target: [
              connectorExternalResource.connectionId,
              connectorExternalResource.providerResourceId,
            ],
          })
          .returning(),
      catch: (cause) =>
        new ConnectorsRepositoryError({
          cause,
          operation: "upsertConnectorExternalResource",
        }),
    })

    return yield* requireSingleRecord(rows, {
      message: "Connector external resource upsert did not return a row.",
      operation: "upsertConnectorExternalResource",
    })
  })

  const getConnectorExternalResourceEffect = Effect.fn("connectors.repository.getExternalResource")(
    function* (input: GetConnectorExternalResourceRecordInput) {
      const rows = yield* Effect.tryPromise({
        try: () =>
          database
            .select()
            .from(connectorExternalResource)
            .where(
              and(
                eq(connectorExternalResource.id, input.externalResourceId),
                eq(connectorExternalResource.organizationId, input.organizationId)
              )
            )
            .limit(1),
        catch: (cause) =>
          new ConnectorsRepositoryError({
            cause,
            operation: "getConnectorExternalResource",
          }),
      })

      return rows[0] ?? null
    }
  )

  const listConnectorExternalResourcesEffect = Effect.fn(
    "connectors.repository.listExternalResources"
  )(function* (input: ListConnectorExternalResourceRecordsInput) {
    return yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(connectorExternalResource)
          .where(and(...createExternalResourceConditions(input)))
          .orderBy(
            desc(connectorExternalResource.lastSeenAt),
            desc(connectorExternalResource.updatedAt)
          )
          .limit(input.limit),
      catch: (cause) =>
        new ConnectorsRepositoryError({
          cause,
          operation: "listConnectorExternalResources",
        }),
    })
  })

  const markMissingConnectorExternalResourcesDeletedEffect = Effect.fn(
    "connectors.repository.markMissingExternalResourcesDeleted"
  )(function* (input: MarkMissingConnectorExternalResourcesDeletedRecordInput) {
    const seenProviderResourceIds = [...new Set(input.seenProviderResourceIds)]
    const conditions = [
      eq(connectorExternalResource.connectionId, input.connectionId),
      eq(connectorExternalResource.organizationId, input.organizationId),
      eq(connectorExternalResource.providerId, input.providerId),
      ne(connectorExternalResource.status, "deleted"),
    ]

    if (seenProviderResourceIds.length > 0) {
      conditions.push(
        not(inArray(connectorExternalResource.providerResourceId, seenProviderResourceIds))
      )
    }

    const rows = yield* Effect.tryPromise({
      try: () =>
        database
          .update(connectorExternalResource)
          .set({
            status: "deleted",
            updatedAt: input.updatedAt,
          })
          .where(and(...conditions))
          .returning({ id: connectorExternalResource.id }),
      catch: (cause) =>
        new ConnectorsRepositoryError({
          cause,
          operation: "markMissingConnectorExternalResourcesDeleted",
        }),
    })

    return rows.length
  })

  const createConnectorExternalArtifactEffect = Effect.fn(
    "connectors.repository.createExternalArtifact"
  )(function* (input: CreateConnectorExternalArtifactRecordInput) {
    const rows = yield* Effect.tryPromise({
      try: () => database.insert(connectorExternalArtifact).values(input).returning(),
      catch: (cause) =>
        new ConnectorsRepositoryError({
          cause,
          operation: "createConnectorExternalArtifact",
        }),
    })

    return yield* requireSingleRecord(rows, {
      message: "Connector external artifact insert did not return a row.",
      operation: "createConnectorExternalArtifact",
    })
  })

  const getConnectorExternalArtifactEffect = Effect.fn("connectors.repository.getExternalArtifact")(
    function* (input: GetConnectorExternalArtifactRecordInput) {
      const rows = yield* Effect.tryPromise({
        try: () =>
          database
            .select()
            .from(connectorExternalArtifact)
            .where(
              and(
                eq(connectorExternalArtifact.id, input.externalArtifactId),
                eq(connectorExternalArtifact.organizationId, input.organizationId)
              )
            )
            .limit(1),
        catch: (cause) =>
          new ConnectorsRepositoryError({
            cause,
            operation: "getConnectorExternalArtifact",
          }),
      })

      return rows[0] ?? null
    }
  )

  const listConnectorExternalArtifactsEffect = Effect.fn(
    "connectors.repository.listExternalArtifacts"
  )(function* (input: ListConnectorExternalArtifactRecordsInput) {
    return yield* Effect.tryPromise({
      try: () =>
        database
          .select()
          .from(connectorExternalArtifact)
          .where(and(...createExternalArtifactConditions(input)))
          .orderBy(
            desc(connectorExternalArtifact.fetchedAt),
            desc(connectorExternalArtifact.createdAt)
          )
          .limit(input.limit),
      catch: (cause) =>
        new ConnectorsRepositoryError({
          cause,
          operation: "listConnectorExternalArtifacts",
        }),
    })
  })

  return {
    createConnectorConnectionEffect,
    createConnectorExternalArtifactEffect,
    createConnectorSyncJobEffect,
    getConnectorConnectionEffect,
    getConnectorExternalArtifactEffect,
    getConnectorExternalResourceEffect,
    getConnectorSyncCursorEffect,
    getConnectorSyncJobEffect,
    listConnectorConnectionsEffect,
    listConnectorExternalArtifactsEffect,
    listConnectorExternalResourcesEffect,
    markMissingConnectorExternalResourcesDeletedEffect,
    updateConnectorConnectionHealthEffect,
    updateConnectorSyncJobCompletedEffect,
    updateConnectorSyncJobFailedEffect,
    upsertConnectorExternalResourceEffect,
    upsertConnectorSyncCursorEffect,
  }
}

function createConnectionWriteError(cause: unknown): ConnectorConnectionWriteError {
  if (
    isPostgresError(
      cause,
      POSTGRES_SQLSTATE.uniqueViolation,
      "connector_connection_credential_ref_unique"
    )
  ) {
    return new ConnectorsConflictError({
      conflictType: "credential_ref",
      resourceType: "connector_connection",
    })
  }

  return new ConnectorsRepositoryError({
    cause,
    operation: "createConnectorConnection",
  })
}

function createConnectionConditions(input: ListConnectorConnectionRecordsInput) {
  const conditions = [eq(connectorConnection.organizationId, input.organizationId)]

  if (input.providerId) {
    conditions.push(eq(connectorConnection.providerId, input.providerId))
  }

  if (input.status) {
    conditions.push(eq(connectorConnection.status, input.status))
  }

  return conditions
}

function createExternalResourceConditions(input: ListConnectorExternalResourceRecordsInput) {
  const conditions = [eq(connectorExternalResource.organizationId, input.organizationId)]

  if (input.connectionId) {
    conditions.push(eq(connectorExternalResource.connectionId, input.connectionId))
  }

  if (input.providerId) {
    conditions.push(eq(connectorExternalResource.providerId, input.providerId))
  }

  if (input.status) {
    conditions.push(eq(connectorExternalResource.status, input.status))
  }

  return conditions
}

function createExternalArtifactConditions(input: ListConnectorExternalArtifactRecordsInput) {
  const conditions = [eq(connectorExternalArtifact.organizationId, input.organizationId)]

  if (input.connectionId) {
    conditions.push(eq(connectorExternalArtifact.connectionId, input.connectionId))
  }

  if (input.externalResourceId) {
    conditions.push(eq(connectorExternalArtifact.externalResourceId, input.externalResourceId))
  }

  if (input.syncJobId) {
    conditions.push(eq(connectorExternalArtifact.syncJobId, input.syncJobId))
  }

  return conditions
}

function requireSingleRecord<T>(
  rows: readonly T[],
  args: {
    readonly message: string
    readonly operation: string
  }
): Effect.Effect<T, ConnectorsRepositoryError> {
  const row = rows[0]

  if (!row) {
    return Effect.fail(
      new ConnectorsRepositoryError({
        cause: new Error(args.message),
        operation: args.operation,
      })
    )
  }

  return Effect.succeed(row)
}
