import { runDatabaseTransactionEffect } from "@repo/db/transaction"
import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { createDrizzleAgentsRepository } from "./repository/index.js"

describe("agents repository transaction executor compatibility", () => {
  it("accepts transaction executors for Drizzle agents repositories", () => {
    const program = runDatabaseTransactionEffect((transaction) =>
      Effect.sync(() => createDrizzleAgentsRepository(transaction))
    )

    expect(program).toBeDefined()
  })
})
