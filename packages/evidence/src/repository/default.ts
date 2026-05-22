import { Effect } from "effect"

import { EvidenceRepositoryError } from "../errors.js"
import { createDrizzleEvidenceRepository } from "./drizzle.js"

export const createDefaultEvidenceRepositoryEffect = Effect.fn("evidence.repository.createDefault")(
  function* () {
    const { db } = yield* Effect.tryPromise({
      try: () => import("@repo/db/client"),
      catch: (cause) =>
        new EvidenceRepositoryError({
          cause,
          operation: "createDefaultEvidenceRepository",
        }),
    })

    return createDrizzleEvidenceRepository(db)
  }
)
