import { readFileSync } from "node:fs"

import { describe, expect, it } from "vitest"

describe("storage object migrations", () => {
  it("classifies pre-marker pending rows as ambiguous upload attempts", () => {
    const migrationSql = readFileSync(
      new URL("../../migrations/0013_supreme_exodus.sql", import.meta.url),
      "utf8"
    )

    expect(migrationSql).toMatch(
      /UPDATE "storage_object"\s+SET "upload_attempted_at" = CURRENT_TIMESTAMP\s+WHERE "status" = 'pending';/
    )
  })
})
