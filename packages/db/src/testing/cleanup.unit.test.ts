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
      auditEventIds: ["audit_1", "audit_1"],
      apiKeyIds: ["key_1", "key_1"],
      organizationIds: ["org_1", "org_1"],
      projectIds: ["project_1"],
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
        sql: 'delete from "project" where "id" = any($1::text[])',
        values: [["project_1"]],
      },
      {
        sql: 'delete from "project" where "organization_id" = any($1::text[])',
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
