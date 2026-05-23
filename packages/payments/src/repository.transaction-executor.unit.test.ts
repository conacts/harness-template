import { Effect } from "effect"
import { describe, it } from "vitest"

import { runDatabaseTransactionEffect } from "@repo/db/transaction"

import { createDrizzlePaymentsRepository } from "./repository.js"

describe("payments repository transaction executor compatibility", () => {
  it("accepts transaction executors for Drizzle payments repositories", () => {
    const program = runDatabaseTransactionEffect((transaction) =>
      Effect.sync(() => createDrizzlePaymentsRepository(transaction))
    )

    void program
  })
})
