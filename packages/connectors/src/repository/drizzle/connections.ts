import { and, desc, eq } from "drizzle-orm"
import { Effect } from "effect"

import { isPostgresError, POSTGRES_SQLSTATE } from "@repo/db/postgres-errors"
import { connectorConnection } from "@repo/db/schema"

import { ConnectorsConflictError, ConnectorsRepositoryError } from "../../errors.js"
import { postgresCText } from "../../repository-ordering.js"
import type {
  ConnectorConnectionWriteError,
  ConnectorsDatabase,
  ConnectorsRepository,
  CreateConnectorConnectionRecordInput,
  GetConnectorConnectionRecordInput,
  ListConnectorConnectionRecordsInput,
  UpdateConnectorConnectionHealthRecordInput,
} from "../types.js"
import { requireSingleRecord } from "./shared.js"

export function createDrizzleConnectorConnectionRepository(
  database: ConnectorsDatabase
): Pick<
  ConnectorsRepository,
  | "createConnectorConnectionEffect"
  | "getConnectorConnectionEffect"
  | "listConnectorConnectionsEffect"
  | "updateConnectorConnectionHealthEffect"
> {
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
            .orderBy(
              desc(connectorConnection.createdAt),
              desc(connectorConnection.updatedAt),
              desc(postgresCText(connectorConnection.id))
            )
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

  return {
    createConnectorConnectionEffect,
    getConnectorConnectionEffect,
    listConnectorConnectionsEffect,
    updateConnectorConnectionHealthEffect,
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
