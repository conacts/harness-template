import { Effect } from "effect"
import { describe, it } from "vitest"

import { runDatabaseTransactionEffect } from "@repo/db/transaction"

import { createDrizzleWorkspaceRepository } from "./repository.js"

describe("workspace repository transaction executor compatibility", () => {
  it("accepts transaction executors for Drizzle workspace repositories", () => {
    const program = runDatabaseTransactionEffect((transaction) =>
      Effect.sync(() => createDrizzleWorkspaceRepository(transaction))
    )

    void program
  })
})
