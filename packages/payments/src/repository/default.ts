import { Effect } from "effect"

import { PaymentsRepositoryError } from "../errors.js"
import { createDrizzlePaymentsRepository } from "./drizzle.js"

export const createDefaultPaymentsRepositoryEffect = Effect.fn("payments.repository.createDefault")(
  function* () {
    const { db } = yield* Effect.tryPromise({
      try: () => import("@repo/db/client"),
      catch: (cause) =>
        new PaymentsRepositoryError({
          cause,
          operation: "createDefaultPaymentsRepository",
        }),
    })

    return createDrizzlePaymentsRepository(db)
  }
)
