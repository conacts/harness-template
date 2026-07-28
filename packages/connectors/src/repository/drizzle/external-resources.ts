import { and, desc, eq, inArray, ne, not } from "drizzle-orm"
import { Effect } from "effect"

import { connectorExternalResource } from "@repo/db/schema"

import { ConnectorsRepositoryError } from "../../errors.js"
import { postgresCText } from "../../repository-ordering.js"
import type {
  ConnectorsDatabase,
  ConnectorsRepository,
  GetConnectorExternalResourceRecordInput,
  ListConnectorExternalResourceRecordsInput,
  MarkMissingConnectorExternalResourcesDeletedRecordInput,
  UpsertConnectorExternalResourceRecordInput,
} from "../types.js"
import { requireSingleRecord } from "./shared.js"

export function createDrizzleConnectorExternalResourceRepository(
  database: ConnectorsDatabase
): Pick<
  ConnectorsRepository,
  | "getConnectorExternalResourceEffect"
  | "listConnectorExternalResourcesEffect"
  | "markMissingConnectorExternalResourcesDeletedEffect"
  | "upsertConnectorExternalResourceEffect"
> {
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
            desc(connectorExternalResource.updatedAt),
            desc(postgresCText(connectorExternalResource.id))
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

  return {
    getConnectorExternalResourceEffect,
    listConnectorExternalResourcesEffect,
    markMissingConnectorExternalResourcesDeletedEffect,
    upsertConnectorExternalResourceEffect,
  }
}

function createExternalResourceConditions(input: ListConnectorExternalResourceRecordsInput) {
  const conditions = [eq(connectorExternalResource.organizationId, input.organizationId)]

  if (input.connectionId !== undefined && input.connectionId.length > 0) {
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
