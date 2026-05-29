import { readdirSync, readFileSync } from "node:fs"

import { describe, expect, it } from "vitest"

import { getUpdatedAtTableNames } from "./updated-at.js"

function readMigrationSql() {
  const migrationDirectory = new URL("../../migrations/", import.meta.url)

  return readdirSync(migrationDirectory)
    .filter((fileName) => fileName.endsWith(".sql"))
    .sort()
    .map((fileName) => readFileSync(new URL(fileName, migrationDirectory), "utf8"))
    .join("\n")
}

describe("database-managed updated_at triggers", () => {
  it("keeps updated_at table discovery explicit", () => {
    expect(getUpdatedAtTableNames()).toEqual([
      "account",
      "agent_approval_request",
      "agent_profile",
      "agent_run",
      "agent_tool_invocation",
      "ai_generations",
      "apikey",
      "billing_checkout_session",
      "billing_customer",
      "billing_subscription",
      "chat",
      "chat_stream",
      "connector_connection",
      "connector_external_artifact",
      "connector_external_resource",
      "connector_sync_cursor",
      "connector_sync_job",
      "document",
      "document_parse_run",
      "evidence_claim",
      "export_artifact",
      "export_storage_cleanup_request",
      "organization",
      "session",
      "storage_object",
      "user",
      "verification",
      "workspace",
      "workspace_outbox_event",
    ])
  })

  it("keeps migrations aligned with schema tables that use updated_at", () => {
    const migrationSql = readMigrationSql()
    for (const tableName of getUpdatedAtTableNames()) {
      expect(migrationSql).toContain(`CREATE TRIGGER ${tableName}_set_updated_at`)
      expect(migrationSql).toContain(`BEFORE UPDATE ON "${tableName}"`)
    }
  })
})
