import { createDrizzleAuditEventRepository } from "@repo/audit"
import { runDatabaseTransactionEffect } from "@repo/db/transaction"
import { Effect } from "effect"
import { describe, expect, it } from "vitest"

import { createDrizzleEvidenceRepository } from "./drizzle.js"

describe("repository transaction executor compatibility", () => {
  it("accepts transaction executors for audit and evidence repositories", () => {
    const program = runDatabaseTransactionEffect((transaction) =>
      Effect.sync(() => ({
        audit: createDrizzleAuditEventRepository(transaction),
        evidence: createDrizzleEvidenceRepository(transaction),
      }))
    )

    expect(program).toBeDefined()
  })
})
