import { Effect } from "effect"

import { ConnectorsRepositoryError } from "../errors.js"
import { createDrizzleConnectorsRepository } from "./drizzle/index.js"

export const createDefaultConnectorsRepositoryEffect = Effect.fn(
  "connectors.repository.createDefault"
)(function* () {
  const { db } = yield* Effect.tryPromise({
    try: () => import("@repo/db/client"),
    catch: (cause) =>
      new ConnectorsRepositoryError({
        cause,
        operation: "createDefaultConnectorsRepository",
      }),
  })

  return createDrizzleConnectorsRepository(db)
})
