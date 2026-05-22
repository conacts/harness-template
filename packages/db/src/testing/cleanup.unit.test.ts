import { describe, expect, it } from "vitest"

import { cleanupTestDatabaseResources } from "./cleanup.js"

describe("database cleanup helpers", () => {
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
      aiGenerationIds: ["ai_gen_1", "ai_gen_1"],
      auditEventIds: ["audit_1", "audit_1"],
      apiKeyIds: ["key_1", "key_1"],
      conversationAttachmentIds: ["convatt_1", "convatt_1"],
      conversationCitationIds: ["convcite_1", "convcite_1"],
      conversationIds: ["conv_1", "conv_1"],
      conversationMessageIds: ["convmsg_1", "convmsg_1"],
      conversationParticipantIds: ["convpart_1", "convpart_1"],
      conversationStreamIds: ["convstream_1", "convstream_1"],
      documentChunkIds: ["docchunk_1", "docchunk_1"],
      documentIds: ["doc_1", "doc_1"],
      documentParseRunIds: ["docparse_1", "docparse_1"],
      documentSourceSpanIds: ["docspan_1", "docspan_1"],
      documentVersionIds: ["docver_1", "docver_1"],
      organizationIds: ["org_1", "org_1"],
      workspaceIds: ["workspace_1"],
      storageObjectIds: ["obj_1", "obj_1"],
      userIds: ["user_1"],
    })

    expect(calls).toEqual([
      {
        sql: 'delete from "audit_event" where "id" = any($1::text[])',
        values: [["audit_1"]],
      },
      {
        sql: 'delete from "audit_event" where "organization_id" = any($1::text[])',
        values: [["org_1"]],
      },
      {
        sql: 'delete from "ai_generations" where "id" = any($1::text[])',
        values: [["ai_gen_1"]],
      },
      {
        sql: 'delete from "ai_generations" where "organization_id" = any($1::text[])',
        values: [["org_1"]],
      },
      {
        sql: 'delete from "ai_generations" where "workspace_id" = any($1::text[])',
        values: [["workspace_1"]],
      },
      {
        sql: 'delete from "ai_generations" where "created_by_user_id" = any($1::text[])',
        values: [["user_1"]],
      },
      {
        sql: 'delete from "conversation_message_attachment" where "id" = any($1::text[])',
        values: [["convatt_1"]],
      },
      {
        sql: 'delete from "conversation_message_attachment" where "conversation_id" = any($1::text[])',
        values: [["conv_1"]],
      },
      {
        sql: 'delete from "conversation_message_attachment" where "organization_id" = any($1::text[])',
        values: [["org_1"]],
      },
      {
        sql: 'delete from "conversation_message_citation" where "id" = any($1::text[])',
        values: [["convcite_1"]],
      },
      {
        sql: 'delete from "conversation_message_citation" where "conversation_id" = any($1::text[])',
        values: [["conv_1"]],
      },
      {
        sql: 'delete from "conversation_message_citation" where "organization_id" = any($1::text[])',
        values: [["org_1"]],
      },
      {
        sql: 'delete from "conversation_stream" where "id" = any($1::text[])',
        values: [["convstream_1"]],
      },
      {
        sql: 'delete from "conversation_stream" where "conversation_id" = any($1::text[])',
        values: [["conv_1"]],
      },
      {
        sql: 'delete from "conversation_stream" where "organization_id" = any($1::text[])',
        values: [["org_1"]],
      },
      {
        sql: 'delete from "conversation_participant" where "id" = any($1::text[])',
        values: [["convpart_1"]],
      },
      {
        sql: 'delete from "conversation_participant" where "conversation_id" = any($1::text[])',
        values: [["conv_1"]],
      },
      {
        sql: 'delete from "conversation_participant" where "organization_id" = any($1::text[])',
        values: [["org_1"]],
      },
      {
        sql: 'delete from "conversation_message" where "id" = any($1::text[])',
        values: [["convmsg_1"]],
      },
      {
        sql: 'delete from "conversation_message" where "conversation_id" = any($1::text[])',
        values: [["conv_1"]],
      },
      {
        sql: 'delete from "conversation_message" where "organization_id" = any($1::text[])',
        values: [["org_1"]],
      },
      {
        sql: 'delete from "conversation" where "id" = any($1::text[])',
        values: [["conv_1"]],
      },
      {
        sql: 'delete from "conversation" where "organization_id" = any($1::text[])',
        values: [["org_1"]],
      },
      {
        sql: 'delete from "conversation" where "owner_user_id" = any($1::text[])',
        values: [["user_1"]],
      },
      {
        sql: 'delete from "document_source_span" where "id" = any($1::text[])',
        values: [["docspan_1"]],
      },
      {
        sql: 'delete from "document_source_span" where "organization_id" = any($1::text[])',
        values: [["org_1"]],
      },
      {
        sql: 'delete from "document_chunk" where "id" = any($1::text[])',
        values: [["docchunk_1"]],
      },
      {
        sql: 'delete from "document_chunk" where "organization_id" = any($1::text[])',
        values: [["org_1"]],
      },
      {
        sql: 'delete from "document_parse_run" where "id" = any($1::text[])',
        values: [["docparse_1"]],
      },
      {
        sql: 'delete from "document_parse_run" where "organization_id" = any($1::text[])',
        values: [["org_1"]],
      },
      {
        sql: 'delete from "document_version" where "id" = any($1::text[])',
        values: [["docver_1"]],
      },
      {
        sql: 'delete from "document_version" where "organization_id" = any($1::text[])',
        values: [["org_1"]],
      },
      {
        sql: 'delete from "document" where "id" = any($1::text[])',
        values: [["doc_1"]],
      },
      {
        sql: 'delete from "document" where "organization_id" = any($1::text[])',
        values: [["org_1"]],
      },
      {
        sql: 'delete from "storage_object" where "id" = any($1::text[])',
        values: [["obj_1"]],
      },
      {
        sql: 'delete from "storage_object" where "organization_id" = any($1::text[])',
        values: [["org_1"]],
      },
      {
        sql: 'delete from "storage_object" where "created_by_user_id" = any($1::text[])',
        values: [["user_1"]],
      },
      {
        sql: 'delete from "workspace" where "id" = any($1::text[])',
        values: [["workspace_1"]],
      },
      {
        sql: 'delete from "workspace" where "organization_id" = any($1::text[])',
        values: [["org_1"]],
      },
      {
        sql: 'delete from "apikey" where "id" = any($1::text[])',
        values: [["key_1"]],
      },
      {
        sql: 'delete from "apikey" where "reference_id" = any($1::text[])',
        values: [["org_1", "user_1"]],
      },
      {
        sql: 'delete from "invitation" where "organization_id" = any($1::text[])',
        values: [["org_1"]],
      },
      {
        sql: 'delete from "invitation" where "inviter_id" = any($1::text[])',
        values: [["user_1"]],
      },
      {
        sql: 'delete from "member" where "organization_id" = any($1::text[])',
        values: [["org_1"]],
      },
      {
        sql: 'delete from "member" where "user_id" = any($1::text[])',
        values: [["user_1"]],
      },
      {
        sql: 'delete from "session" where "active_organization_id" = any($1::text[])',
        values: [["org_1"]],
      },
      {
        sql: 'delete from "session" where "user_id" = any($1::text[])',
        values: [["user_1"]],
      },
      {
        sql: 'delete from "session" where "impersonated_by" = any($1::text[])',
        values: [["user_1"]],
      },
      {
        sql: 'delete from "account" where "user_id" = any($1::text[])',
        values: [["user_1"]],
      },
      {
        sql: 'delete from "organization" where "id" = any($1::text[])',
        values: [["org_1"]],
      },
      {
        sql: 'delete from "user" where "id" = any($1::text[])',
        values: [["user_1"]],
      },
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
