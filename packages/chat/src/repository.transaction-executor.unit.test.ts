import { runDatabaseTransactionEffect } from "@repo/db/transaction"
import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { createDrizzleChatRepository } from "./repository/index.js"

describe("chat repository transaction executor compatibility", () => {
  it("accepts transaction executors for Drizzle chat repositories", () => {
    const program = runDatabaseTransactionEffect((transaction) =>
      Effect.sync(() => createDrizzleChatRepository(transaction))
    )

    expect(program).toBeDefined()
  })
})
