import { runDatabaseTransactionEffect } from "@repo/db/transaction"
import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { createDrizzleAiGenerationRepository } from "./repository.js"

describe("AI generation repository transaction executor compatibility", () => {
  it("accepts transaction executors for Drizzle AI generation repositories", () => {
    const program = runDatabaseTransactionEffect((transaction) =>
      Effect.sync(() => createDrizzleAiGenerationRepository(transaction))
    )

    expect(program).toBeDefined()
  })
})
