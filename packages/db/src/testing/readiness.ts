type Queryable = {
  query: (sql: string, values: unknown[]) => Promise<unknown>
}

type MissingTableRow = {
  table_name: string
}

const currentTestDatabaseSchemaTableNames = [
  "account",
  "agent_approval_request",
  "agent_artifact",
  "agent_permission_snapshot",
  "agent_profile",
  "agent_run",
  "agent_run_step",
  "agent_tool_invocation",
  "ai_generations",
  "apikey",
  "audit_event",
  "billing_checkout_session",
  "billing_customer",
  "billing_subscription",
  "chat",
  "chat_message",
  "chat_message_attachment",
  "chat_message_citation",
  "chat_participant",
  "chat_stream",
  "connector_connection",
  "connector_external_artifact",
  "connector_external_resource",
  "connector_sync_cursor",
  "connector_sync_job",
  "document",
  "document_chunk",
  "document_parse_run",
  "document_source_span",
  "document_version",
  "evidence_citation",
  "evidence_claim",
  "export_artifact",
  "export_storage_cleanup_request",
  "invitation",
  "ingress_rate_limit",
  "member",
  "organization",
  "rate_limit",
  "session",
  "storage_object",
  "user",
  "verification",
  "workspace",
  "workspace_outbox_event",
] as const

const missingCurrentSchemaTablesQuery = [
  'select "required_table"."table_name"',
  'from unnest($1::text[]) as "required_table"("table_name")',
  'where to_regclass(\'public.\' || quote_ident("required_table"."table_name")) is null',
  'order by "required_table"."table_name"',
].join(" ")

export class TestDatabaseNotReadyError extends Error {
  readonly missingTables: string[]

  constructor(missingTables: string[]) {
    super(
      [
        `Test database schema is not ready; missing required tables: ${missingTables.join(", ")}.`,
        "Run `pnpm db:setup` for this worktree before running DB-backed tests.",
      ].join(" ")
    )
    this.name = "TestDatabaseNotReadyError"
    this.missingTables = missingTables
  }
}

export async function assertTestDatabaseReady(database: Queryable): Promise<void> {
  const result = await database.query(missingCurrentSchemaTablesQuery, [
    [...currentTestDatabaseSchemaTableNames],
  ])
  const missingTables = readMissingTables(result)

  if (missingTables.length > 0) {
    throw new TestDatabaseNotReadyError(missingTables)
  }
}

function readMissingTables(result: unknown): string[] {
  if (!isRecord(result) || !Array.isArray(result.rows)) {
    throw new TypeError("Test database readiness preflight returned an invalid query result.")
  }

  return result.rows.map((row) => {
    if (!isRecord(row) || typeof row.table_name !== "string") {
      throw new TypeError("Test database readiness preflight returned an invalid table row.")
    }

    return row.table_name
  })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}
