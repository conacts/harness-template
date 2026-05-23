import { runDatabaseTransactionEffect } from "@repo/db/transaction"
import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { createDrizzleDocumentsRepository } from "./repository.js"

describe("documents repository transaction executor compatibility", () => {
  it("accepts transaction executors for Drizzle documents repositories", () => {
    const program = runDatabaseTransactionEffect((transaction) =>
      Effect.sync(() => createDrizzleDocumentsRepository(transaction))
    )

    expect(program).toBeDefined()
  })
})
