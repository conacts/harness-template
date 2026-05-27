import { and, eq } from "drizzle-orm"
import { Effect } from "effect"

import { connectorSyncCursor } from "@repo/db/schema"

import { ConnectorsRepositoryError } from "../../errors.js"
import type {
  ConnectorsDatabase,
  ConnectorsRepository,
  GetConnectorSyncCursorRecordInput,
  UpsertConnectorSyncCursorRecordInput,
} from "../types.js"
import { requireSingleRecord } from "./shared.js"

export function createDrizzleConnectorSyncCursorRepository(
  database: ConnectorsDatabase
): Pick<ConnectorsRepository, "getConnectorSyncCursorEffect" | "upsertConnectorSyncCursorEffect"> {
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

  return {
    getConnectorSyncCursorEffect,
    upsertConnectorSyncCursorEffect,
  }
}
