import { Effect } from "effect"

import { ExportRepositoryError } from "../errors.js"
import { createDrizzleExportsRepository } from "./drizzle.js"

export const createDefaultExportsRepositoryEffect = Effect.fn("exports.repository.createDefault")(
  function* () {
    const { db } = yield* Effect.tryPromise({
      try: () => import("@repo/db/client"),
      catch: (cause) =>
        new ExportRepositoryError({
          cause,
          operation: "createDefaultExportsRepository",
        }),
    })

    return createDrizzleExportsRepository(db)
  }
)
