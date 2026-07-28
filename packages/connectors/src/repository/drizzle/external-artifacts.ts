import { and, desc, eq } from "drizzle-orm"
import { Effect } from "effect"

import { connectorExternalArtifact } from "@repo/db/schema"

import { ConnectorsRepositoryError } from "../../errors.js"
import { postgresCText } from "../../repository-ordering.js"
import type {
  ConnectorsDatabase,
  ConnectorsRepository,
  CreateConnectorExternalArtifactRecordInput,
  GetConnectorExternalArtifactRecordInput,
  ListConnectorExternalArtifactRecordsInput,
} from "../types.js"
import { requireSingleRecord } from "./shared.js"

export function createDrizzleConnectorExternalArtifactRepository(
  database: ConnectorsDatabase
): Pick<
  ConnectorsRepository,
  | "createConnectorExternalArtifactEffect"
  | "getConnectorExternalArtifactEffect"
  | "listConnectorExternalArtifactsEffect"
> {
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
            desc(connectorExternalArtifact.createdAt),
            desc(postgresCText(connectorExternalArtifact.id))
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
    createConnectorExternalArtifactEffect,
    getConnectorExternalArtifactEffect,
    listConnectorExternalArtifactsEffect,
  }
}

function createExternalArtifactConditions(input: ListConnectorExternalArtifactRecordsInput) {
  const conditions = [eq(connectorExternalArtifact.organizationId, input.organizationId)]

  if (input.connectionId !== undefined && input.connectionId.length > 0) {
    conditions.push(eq(connectorExternalArtifact.connectionId, input.connectionId))
  }

  if (input.externalResourceId !== undefined && input.externalResourceId.length > 0) {
    conditions.push(eq(connectorExternalArtifact.externalResourceId, input.externalResourceId))
  }

  if (input.syncJobId !== undefined && input.syncJobId.length > 0) {
    conditions.push(eq(connectorExternalArtifact.syncJobId, input.syncJobId))
  }

  return conditions
}
