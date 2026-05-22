import { readFileSync } from "node:fs"

import { describe, expect, it } from "vitest"

import { generateUpdatedAtTriggersSql, getUpdatedAtTableNames } from "./updated-at.js"

describe("database-managed updated_at triggers", () => {
  it("keeps the custom trigger migration aligned with schema tables", () => {
    const triggerMigration = readFileSync(
      new URL("../../migrations/0001_set_updated_at_triggers.sql", import.meta.url),
      "utf8"
    )

    expect(getUpdatedAtTableNames()).toEqual([
      "account",
      "agent_approval_request",
      "agent_profile",
      "agent_run",
      "agent_tool_invocation",
      "ai_generations",
      "apikey",
      "chat",
      "chat_stream",
      "document",
      "document_parse_run",
      "organization",
      "session",
      "storage_object",
      "user",
      "verification",
      "workspace",
    ])

    for (const tableName of getUpdatedAtTableNames()) {
      expect(triggerMigration).toContain(`CREATE TRIGGER ${tableName}_set_updated_at`)
      expect(triggerMigration).toContain(`BEFORE UPDATE ON "${tableName}"`)
    }
  })

  it("can regenerate the custom trigger migration from the Drizzle schema", () => {
    expect(
      readFileSync(
        new URL("../../migrations/0001_set_updated_at_triggers.sql", import.meta.url),
        "utf8"
      )
    ).toBe(generateUpdatedAtTriggersSql())
  })
})
