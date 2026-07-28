import { describe, expect, it } from "vitest"

import { cleanupTestDatabaseResources } from "./cleanup.js"
import { assertTestDatabaseReady, TestDatabaseNotReadyError } from "./readiness.js"

describe("database cleanup helpers", () => {
  it("accepts a database with every table required by DB-backed suites", async () => {
    const calls: Array<{
      sql: string
      values: unknown[]
    }> = []

    await assertTestDatabaseReady({
      async query(sql, values) {
        calls.push({ sql, values })

        return { rows: [] }
      },
    })

    expect(calls).toHaveLength(1)
    expect(calls[0]?.sql).toContain("to_regclass")
    expect(calls[0]?.values).toEqual([
      [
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
        "ingress_rate_limit",
        "invitation",
        "member",
        "organization",
        "rate_limit",
        "session",
        "storage_object",
        "user",
        "verification",
        "workspace",
        "workspace_outbox_event",
      ],
    ])
  })

  it("fails before cleanup with the standard setup command when a Connector table is missing", async () => {
    const error = await assertTestDatabaseReady({
      async query() {
        return {
          rows: [{ table_name: "connector_connection" }],
        }
      },
    }).catch((cause: unknown) => cause)

    expect(error).toBeInstanceOf(TestDatabaseNotReadyError)
    expect(error).toMatchObject({
      missingTables: ["connector_connection"],
      name: "TestDatabaseNotReadyError",
    })
    if (!(error instanceof Error)) {
      throw new Error("Expected database readiness failure to be an Error.")
    }
    expect(error.message).toContain("Run `pnpm db:setup`")
  })

  it("reports every missing current-schema table before DB-backed test work begins", async () => {
    const error = await assertTestDatabaseReady({
      async query() {
        return {
          rows: [
            { table_name: "rate_limit" },
            { table_name: "verification" },
            { table_name: "workspace_outbox_event" },
          ],
        }
      },
    }).catch((cause: unknown) => cause)

    expect(error).toBeInstanceOf(TestDatabaseNotReadyError)
    expect(error).toMatchObject({
      missingTables: ["rate_limit", "verification", "workspace_outbox_event"],
      name: "TestDatabaseNotReadyError",
    })
    if (!(error instanceof Error)) {
      throw new Error("Expected database readiness failure to be an Error.")
    }
    expect(error.message).toContain("Run `pnpm db:setup`")
  })

  it("deletes test resources in dependency order using unique ids", async () => {
    const calls: Array<{
      sql: string
      values: unknown[]
    }> = []
    const database = {
      async query(sql: string, values: unknown[]) {
        calls.push({
          sql,
          values,
        })
      },
    }

    await cleanupTestDatabaseResources(database, {
      agentApprovalRequestIds: ["agent_approval_1", "agent_approval_1"],
      agentArtifactIds: ["agent_artifact_1", "agent_artifact_1"],
      agentPermissionSnapshotIds: ["agent_permission_1", "agent_permission_1"],
      agentProfileIds: ["agent_profile_1", "agent_profile_1"],
      agentRunIds: ["agent_run_1", "agent_run_1"],
      agentRunStepIds: ["agent_step_1", "agent_step_1"],
      agentToolInvocationIds: ["agent_tool_1", "agent_tool_1"],
      aiGenerationIds: ["ai_gen_1", "ai_gen_1"],
      auditEventIds: ["audit_1", "audit_1"],
      apiKeyIds: ["key_1", "key_1"],
      billingCheckoutSessionIds: ["billing_checkout_1", "billing_checkout_1"],
      billingCustomerIds: ["billing_customer_1", "billing_customer_1"],
      billingSubscriptionIds: ["billing_subscription_1", "billing_subscription_1"],
      chatAttachmentIds: ["chatatt_1", "chatatt_1"],
      chatCitationIds: ["chatcite_1", "chatcite_1"],
      chatIds: ["chat_1", "chat_1"],
      chatMessageIds: ["chatmsg_1", "chatmsg_1"],
      chatParticipantIds: ["chatpart_1", "chatpart_1"],
      chatStreamIds: ["chatstream_1", "chatstream_1"],
      documentChunkIds: ["docchunk_1", "docchunk_1"],
      documentIds: ["doc_1", "doc_1"],
      documentParseRunIds: ["docparse_1", "docparse_1"],
      documentSourceSpanIds: ["docspan_1", "docspan_1"],
      documentVersionIds: ["docver_1", "docver_1"],
      evidenceCitationIds: ["evidence_citation_1", "evidence_citation_1"],
      evidenceClaimIds: ["evidence_claim_1", "evidence_claim_1"],
      exportArtifactIds: ["export_artifact_1", "export_artifact_1"],
      exportStorageCleanupRequestIds: ["export_cleanup_1", "export_cleanup_1"],
      organizationIds: ["org_1", "org_1"],
      workspaceIds: ["workspace_1"],
      storageObjectIds: ["obj_1", "obj_1"],
      userIds: ["user_1"],
    })

    expect(calls).toEqual([
      query('delete from "audit_event" where "id" = any($1::text[])', ["audit_1"]),
      query('delete from "audit_event" where "organization_id" = any($1::text[])', ["org_1"]),
      query('delete from "agent_artifact" where "id" = any($1::text[])', ["agent_artifact_1"]),
      query('delete from "agent_artifact" where "agent_run_id" = any($1::text[])', ["agent_run_1"]),
      query('delete from "agent_artifact" where "organization_id" = any($1::text[])', ["org_1"]),
      query('delete from "agent_run_step" where "id" = any($1::text[])', ["agent_step_1"]),
      query('delete from "agent_run_step" where "agent_run_id" = any($1::text[])', ["agent_run_1"]),
      query('delete from "agent_run_step" where "organization_id" = any($1::text[])', ["org_1"]),
      query('delete from "agent_approval_request" where "id" = any($1::text[])', [
        "agent_approval_1",
      ]),
      query('delete from "agent_approval_request" where "agent_run_id" = any($1::text[])', [
        "agent_run_1",
      ]),
      query('delete from "agent_approval_request" where "organization_id" = any($1::text[])', [
        "org_1",
      ]),
      query('delete from "agent_tool_invocation" where "id" = any($1::text[])', ["agent_tool_1"]),
      query('delete from "agent_tool_invocation" where "agent_run_id" = any($1::text[])', [
        "agent_run_1",
      ]),
      query('delete from "agent_tool_invocation" where "organization_id" = any($1::text[])', [
        "org_1",
      ]),
      query('delete from "agent_permission_snapshot" where "id" = any($1::text[])', [
        "agent_permission_1",
      ]),
      query('delete from "agent_permission_snapshot" where "agent_run_id" = any($1::text[])', [
        "agent_run_1",
      ]),
      query('delete from "agent_permission_snapshot" where "organization_id" = any($1::text[])', [
        "org_1",
      ]),
      query('delete from "agent_run" where "id" = any($1::text[])', ["agent_run_1"]),
      query('delete from "agent_run" where "agent_profile_id" = any($1::text[])', [
        "agent_profile_1",
      ]),
      query('delete from "agent_run" where "organization_id" = any($1::text[])', ["org_1"]),
      query('delete from "agent_profile" where "id" = any($1::text[])', ["agent_profile_1"]),
      query('delete from "agent_profile" where "organization_id" = any($1::text[])', ["org_1"]),
      query('delete from "chat_message_attachment" where "id" = any($1::text[])', ["chatatt_1"]),
      query('delete from "chat_message_attachment" where "chat_id" = any($1::text[])', ["chat_1"]),
      query('delete from "chat_message_attachment" where "organization_id" = any($1::text[])', [
        "org_1",
      ]),
      query('delete from "chat_message_citation" where "id" = any($1::text[])', ["chatcite_1"]),
      query('delete from "chat_message_citation" where "chat_id" = any($1::text[])', ["chat_1"]),
      query('delete from "chat_message_citation" where "organization_id" = any($1::text[])', [
        "org_1",
      ]),
      query('delete from "chat_stream" where "id" = any($1::text[])', ["chatstream_1"]),
      query('delete from "chat_stream" where "chat_id" = any($1::text[])', ["chat_1"]),
      query('delete from "chat_stream" where "organization_id" = any($1::text[])', ["org_1"]),
      query('delete from "chat_participant" where "id" = any($1::text[])', ["chatpart_1"]),
      query('delete from "chat_participant" where "chat_id" = any($1::text[])', ["chat_1"]),
      query('delete from "chat_participant" where "organization_id" = any($1::text[])', ["org_1"]),
      query('delete from "chat_message" where "id" = any($1::text[])', ["chatmsg_1"]),
      query('delete from "chat_message" where "chat_id" = any($1::text[])', ["chat_1"]),
      query('delete from "chat_message" where "organization_id" = any($1::text[])', ["org_1"]),
      query('delete from "chat" where "id" = any($1::text[])', ["chat_1"]),
      query('delete from "chat" where "organization_id" = any($1::text[])', ["org_1"]),
      query('delete from "chat" where "owner_user_id" = any($1::text[])', ["user_1"]),
      query('delete from "billing_subscription" where "id" = any($1::text[])', [
        "billing_subscription_1",
      ]),
      query('delete from "billing_subscription" where "billing_customer_id" = any($1::text[])', [
        "billing_customer_1",
      ]),
      query('delete from "billing_subscription" where "organization_id" = any($1::text[])', [
        "org_1",
      ]),
      query('delete from "billing_checkout_session" where "id" = any($1::text[])', [
        "billing_checkout_1",
      ]),
      query(
        'delete from "billing_checkout_session" where "billing_customer_id" = any($1::text[])',
        ["billing_customer_1"]
      ),
      query('delete from "billing_checkout_session" where "organization_id" = any($1::text[])', [
        "org_1",
      ]),
      query('delete from "billing_customer" where "id" = any($1::text[])', ["billing_customer_1"]),
      query('delete from "billing_customer" where "organization_id" = any($1::text[])', ["org_1"]),
      query('delete from "export_storage_cleanup_request" where "id" = any($1::text[])', [
        "export_cleanup_1",
      ]),
      query(
        'delete from "export_storage_cleanup_request" where "export_artifact_id" = any($1::text[])',
        ["export_artifact_1"]
      ),
      query(
        'delete from "export_storage_cleanup_request" where "organization_id" = any($1::text[])',
        ["org_1"]
      ),
      query(
        'delete from "export_storage_cleanup_request" where "storage_object_id" = any($1::text[])',
        ["obj_1"]
      ),
      query('delete from "export_artifact" where "id" = any($1::text[])', ["export_artifact_1"]),
      query('delete from "export_artifact" where "organization_id" = any($1::text[])', ["org_1"]),
      query('delete from "export_artifact" where "workspace_id" = any($1::text[])', [
        "workspace_1",
      ]),
      query('delete from "export_artifact" where "created_by_user_id" = any($1::text[])', [
        "user_1",
      ]),
      query('delete from "export_artifact" where "storage_object_id" = any($1::text[])', ["obj_1"]),
      query('delete from "evidence_citation" where "id" = any($1::text[])', [
        "evidence_citation_1",
      ]),
      query('delete from "evidence_citation" where "evidence_claim_id" = any($1::text[])', [
        "evidence_claim_1",
      ]),
      query('delete from "evidence_citation" where "organization_id" = any($1::text[])', ["org_1"]),
      query('delete from "evidence_citation" where "workspace_id" = any($1::text[])', [
        "workspace_1",
      ]),
      query('delete from "evidence_claim" where "id" = any($1::text[])', ["evidence_claim_1"]),
      query('delete from "evidence_claim" where "organization_id" = any($1::text[])', ["org_1"]),
      query('delete from "evidence_claim" where "workspace_id" = any($1::text[])', ["workspace_1"]),
      query('delete from "evidence_claim" where "created_by_user_id" = any($1::text[])', [
        "user_1",
      ]),
      query('delete from "ai_generations" where "id" = any($1::text[])', ["ai_gen_1"]),
      query('delete from "ai_generations" where "organization_id" = any($1::text[])', ["org_1"]),
      query('delete from "ai_generations" where "workspace_id" = any($1::text[])', ["workspace_1"]),
      query('delete from "ai_generations" where "created_by_user_id" = any($1::text[])', [
        "user_1",
      ]),
      query('delete from "document_source_span" where "id" = any($1::text[])', ["docspan_1"]),
      query('delete from "document_source_span" where "organization_id" = any($1::text[])', [
        "org_1",
      ]),
      query('delete from "document_chunk" where "id" = any($1::text[])', ["docchunk_1"]),
      query('delete from "document_chunk" where "organization_id" = any($1::text[])', ["org_1"]),
      query('delete from "document_parse_run" where "id" = any($1::text[])', ["docparse_1"]),
      query('delete from "document_parse_run" where "organization_id" = any($1::text[])', [
        "org_1",
      ]),
      query('delete from "document_version" where "id" = any($1::text[])', ["docver_1"]),
      query('delete from "document_version" where "organization_id" = any($1::text[])', ["org_1"]),
      query('delete from "document" where "id" = any($1::text[])', ["doc_1"]),
      query('delete from "document" where "organization_id" = any($1::text[])', ["org_1"]),
      query('delete from "storage_object" where "id" = any($1::text[])', ["obj_1"]),
      query('delete from "storage_object" where "organization_id" = any($1::text[])', ["org_1"]),
      query('delete from "storage_object" where "created_by_user_id" = any($1::text[])', [
        "user_1",
      ]),
      query('delete from "workspace" where "id" = any($1::text[])', ["workspace_1"]),
      query('delete from "workspace" where "organization_id" = any($1::text[])', ["org_1"]),
      query('delete from "apikey" where "id" = any($1::text[])', ["key_1"]),
      query('delete from "apikey" where "reference_id" = any($1::text[])', ["org_1", "user_1"]),
      query('delete from "invitation" where "organization_id" = any($1::text[])', ["org_1"]),
      query('delete from "invitation" where "inviter_id" = any($1::text[])', ["user_1"]),
      query('delete from "member" where "organization_id" = any($1::text[])', ["org_1"]),
      query('delete from "member" where "user_id" = any($1::text[])', ["user_1"]),
      query('delete from "session" where "active_organization_id" = any($1::text[])', ["org_1"]),
      query('delete from "session" where "user_id" = any($1::text[])', ["user_1"]),
      query('delete from "session" where "impersonated_by" = any($1::text[])', ["user_1"]),
      query('delete from "account" where "user_id" = any($1::text[])', ["user_1"]),
      query('delete from "organization" where "id" = any($1::text[])', ["org_1"]),
      query('delete from "user" where "id" = any($1::text[])', ["user_1"]),
    ])
  })

  it("does not issue delete queries for empty input", async () => {
    const calls: string[] = []

    await cleanupTestDatabaseResources(
      {
        async query(sql) {
          calls.push(sql)
        },
      },
      {}
    )

    expect(calls).toEqual([])
  })
})

function query(sql: string, ids: string[]) {
  return {
    sql,
    values: [ids],
  }
}
