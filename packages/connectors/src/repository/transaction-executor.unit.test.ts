import { createDrizzleAuditEventRepository } from "@repo/audit"
import { runDatabaseTransactionEffect } from "@repo/db/transaction"
import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { createDrizzleConnectorsRepository } from "./drizzle/index.js"

describe("connectors repository transaction executor compatibility", () => {
  it("accepts transaction executors for audit and connector repositories", () => {
    const program = runDatabaseTransactionEffect((transaction) =>
      Effect.sync(() => ({
        audit: createDrizzleAuditEventRepository(transaction),
        connectors: createDrizzleConnectorsRepository(transaction),
      }))
    )

    expect(program).toBeDefined()
  })
})
