import { createDrizzleAuditEventRepository } from "@repo/audit"
import { runDatabaseTransactionEffect } from "@repo/db/transaction"
import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { createDrizzleExportsRepository } from "./drizzle.js"

describe("repository transaction executor compatibility", () => {
  it("accepts transaction executors for Audit and Exports repositories", () => {
    const program = runDatabaseTransactionEffect((transaction) =>
      Effect.sync(() => ({
        audit: createDrizzleAuditEventRepository(transaction),
        exports: createDrizzleExportsRepository(transaction),
      }))
    )

    expect(program).toBeDefined()
  })
})
