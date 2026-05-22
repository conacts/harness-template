import { Effect } from "effect"

import { AgentsRepositoryError } from "../errors.js"
import { createDrizzleAgentsRepository } from "./drizzle.js"

export const createDefaultAgentsRepositoryEffect = Effect.fn("agents.repository.createDefault")(
  function* () {
    const { db } = yield* Effect.tryPromise({
      try: () => import("@repo/db/client"),
      catch: (cause) =>
        new AgentsRepositoryError({
          cause,
          operation: "createDefaultAgentsRepository",
        }),
    })

    return createDrizzleAgentsRepository(db)
  }
)
