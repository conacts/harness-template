import { Effect } from "effect"

import { ChatRepositoryError } from "../errors.js"
import { createDrizzleChatRepository } from "./drizzle.js"

export const createDefaultChatRepositoryEffect = Effect.fn("chat.repository.createDefault")(
  function* () {
    const { db } = yield* Effect.tryPromise({
      try: () => import("@repo/db/client"),
      catch: (cause) =>
        new ChatRepositoryError({
          cause,
          operation: "createDefaultChatRepository",
        }),
    })

    return createDrizzleChatRepository(db)
  }
)
