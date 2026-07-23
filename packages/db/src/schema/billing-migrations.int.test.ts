import { readFileSync } from "node:fs"

import type { Pool, PoolClient } from "pg"
import { beforeAll, describe, expect, it } from "vitest"

import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"

type DbClientModule = typeof import("../client.js")

const migrationTagsThrough0014 = [
  "0000_initial_schema",
  "0001_set_updated_at_triggers",
  "0002_add_evidence_tables",
  "0003_graceful_giant_man",
  "0004_good_titanium_man",
  "0005_famous_meltdown",
  "0006_flimsy_doctor_strange",
  "0007_abandoned_hobgoblin",
  "0008_melodic_leo",
  "0009_special_avengers",
  "0010_dizzy_peter_quill",
  "0011_minor_lethal_legion",
  "0012_military_archangel",
  "0013_supreme_exodus",
  "0014_blushing_frightful_four",
] as const

const migrationStatementBreakpoint = "--> statement-breakpoint"
const pendingHostedClaimIndexName =
  "billing_checkout_session_pending_hosted_organization_provider_u"

let pool: Pool

beforeAll(async () => {
  loadResolvedHarnessEnv()
  const dbClient: DbClientModule = await import("../client.js")

  pool = dbClient.pool
  await pool.query("select 1")
})

describe("billing checkout migrations", () => {
  it("preserves duplicate 0014 pending hosted intents before activating the claim constraint", async () => {
    const client = await pool.connect()
    const schemaName = `billing_migration_${crypto.randomUUID().replaceAll("-", "")}`

    await client.query("begin")

    try {
      await client.query(`create schema "${schemaName}"`)
      await client.query(`set local search_path to "${schemaName}", public`)

      for (const tag of migrationTagsThrough0014) {
        await executeMigration(client, tag, schemaName)
      }

      await client.query(
        `insert into "organization" ("id", "name", "slug")
           values ('org_migration_duplicate', 'Migration Duplicate', 'migration-duplicate')`
      )
      await client.query(
        `insert into "billing_customer"
             ("id", "organization_id", "provider", "provider_customer_id")
           values
             ('customer_migration_duplicate', 'org_migration_duplicate', 'stripe', 'cus_migration_duplicate')`
      )
      await client.query(
        `insert into "billing_checkout_session"
             (
               "id",
               "organization_id",
               "billing_customer_id",
               "provider",
               "provider_checkout_session_id",
               "mode",
               "status",
               "success_url",
               "cancel_url",
               "idempotency_key",
               "metadata_json",
               "created_at"
             )
           values
             (
               'checkout_migration_attached',
               'org_migration_duplicate',
               'customer_migration_duplicate',
               'stripe',
               'cs_migration_attached',
               'subscription',
               'pending',
               'https://example.com/success',
               'https://example.com/cancel',
               'checkout:migration:attached',
               '{"checkoutUrlRequested": true}'::jsonb,
               '2026-07-23T08:00:00.000Z'
             ),
             (
               'checkout_migration_providerless',
               'org_migration_duplicate',
               'customer_migration_duplicate',
               'stripe',
               null,
               'subscription',
               'pending',
               'https://example.com/success',
               'https://example.com/cancel',
               'checkout:migration:providerless',
               '{"checkoutUrlRequested": true}'::jsonb,
               '2026-07-23T08:01:00.000Z'
             )`
      )

      await executeMigration(client, "0015_cool_blacklash", schemaName)

      const migratedRows = await client.query<{
        id: string
        pending_hosted_claim_authoritative: boolean
        provider_checkout_session_id: string | null
        status: string
      }>(
        `select
             "id",
             "pending_hosted_claim_authoritative",
             "provider_checkout_session_id",
             "status"
           from "billing_checkout_session"
           order by "created_at" desc, "id" desc`
      )

      expect(migratedRows.rows).toEqual([
        {
          id: "checkout_migration_providerless",
          pending_hosted_claim_authoritative: true,
          provider_checkout_session_id: null,
          status: "pending",
        },
        {
          id: "checkout_migration_attached",
          pending_hosted_claim_authoritative: false,
          provider_checkout_session_id: "cs_migration_attached",
          status: "pending",
        },
      ])

      const indexRows = await client.query<{ indexname: string }>(
        `select "indexname"
           from "pg_indexes"
           where "schemaname" = $1
             and "indexname" = 'billing_checkout_session_pending_hosted_organization_provider_unique'`,
        [schemaName]
      )

      expect(indexRows.rows).toEqual([
        {
          indexname: pendingHostedClaimIndexName,
        },
      ])

      await client.query("savepoint duplicate_claim")

      let duplicateClaimError: unknown

      try {
        await client.query(
          `insert into "billing_checkout_session"
               (
                 "id",
                 "organization_id",
                 "billing_customer_id",
                 "provider",
                 "mode",
                 "status",
                 "success_url",
                 "cancel_url",
                 "idempotency_key",
                 "metadata_json"
               )
             values
               (
                 'checkout_migration_rejected',
                 'org_migration_duplicate',
                 'customer_migration_duplicate',
                 'stripe',
                 'subscription',
                 'pending',
                 'https://example.com/success',
                 'https://example.com/cancel',
                 'checkout:migration:rejected',
                 '{"checkoutUrlRequested": true}'::jsonb
               )`
        )
      } catch (error) {
        duplicateClaimError = error
      }

      await client.query("rollback to savepoint duplicate_claim")

      expect(duplicateClaimError).toMatchObject({
        code: "23505",
        constraint: pendingHostedClaimIndexName,
      })
    } finally {
      await client.query("rollback")
      client.release()
    }
  }, 30_000)
})

async function executeMigration(
  client: PoolClient,
  tag: string,
  schemaName: string
): Promise<void> {
  const migrationSql = readFileSync(
    new URL(`../../migrations/${tag}.sql`, import.meta.url),
    "utf8"
  ).replaceAll('"public".', `"${schemaName}".`)

  for (const statement of migrationSql.split(migrationStatementBreakpoint)) {
    if (statement.trim()) {
      await client.query(statement)
    }
  }
}
