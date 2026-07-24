import { assertTestDatabaseReady } from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"
import { beforeAll, describe, expect, it } from "vitest"

import { createPostgresIngressRateLimitStore } from "./ingress-rate-limit.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")
  await assertTestDatabaseReady(dbClient.pool)
})

describe("PostgreSQL ingress rate-limit store", () => {
  it("atomically shares a fixed-window counter across concurrent consumers", async () => {
    const key = `ingress:test:${crypto.randomUUID()}`
    const staleKey = `ingress:test:${crypto.randomUUID()}`
    const store = await createPostgresIngressRateLimitStore()

    try {
      await expect(
        dbClient.pool.query<{ indexdef: string }>(
          `
            select "indexdef"
            from "pg_indexes"
            where "schemaname" = current_schema()
              and "tablename" = 'ingress_rate_limit'
              and "indexname" = 'ingress_rate_limit_window_expires_at_idx'
          `
        )
      ).resolves.toMatchObject({
        rows: [{ indexdef: expect.stringContaining("(window_expires_at)") }],
      })
      await dbClient.pool.query(
        `
          insert into "ingress_rate_limit" (
            "key",
            "count",
            "window_started_at",
            "window_expires_at"
          )
          values ($1, 1, 0, 500)
        `,
        [staleKey]
      )
      const results = await Promise.all(
        Array.from({ length: 20 }, () =>
          store.consume({
            key,
            limit: 5,
            now: 1_000,
            windowMs: 1_000,
          })
        )
      )

      expect(results.filter((result) => result.allowed)).toHaveLength(5)
      await expect(
        dbClient.pool.query<{
          count: number
          window_expires_at: string
          window_started_at: string
        }>(
          `
            select "count", "window_started_at", "window_expires_at"
            from "ingress_rate_limit"
            where "key" = $1
          `,
          [key]
        )
      ).resolves.toMatchObject({
        rows: [{ count: 20, window_expires_at: "2000", window_started_at: "1000" }],
      })
      await expect(
        dbClient.pool.query<{ key: string }>(
          'select "key" from "ingress_rate_limit" where "key" = $1',
          [staleKey]
        )
      ).resolves.toMatchObject({ rows: [] })

      await expect(
        store.consume({
          key,
          limit: 5,
          now: 2_000,
          windowMs: 1_000,
        })
      ).resolves.toEqual({
        allowed: true,
        remaining: 4,
        resetAt: 3_000,
      })
    } finally {
      await dbClient.pool.query('delete from "ingress_rate_limit" where "key" = any($1)', [
        [key, staleKey],
      ])
    }
  })

  it("avoids cross-bucket deadlocks while expired clients resume concurrently", async () => {
    const keys = Array.from({ length: 20 }, () => `ingress:test:${crypto.randomUUID()}`)
    const store = await createPostgresIngressRateLimitStore()

    try {
      await dbClient.pool.query(
        `
          insert into "ingress_rate_limit" (
            "key",
            "count",
            "window_started_at",
            "window_expires_at"
          )
          select "key", 1, 0, 500
          from unnest($1::text[]) as "expired"("key")
        `,
        [keys]
      )

      const results = await Promise.all(
        keys.map((key) =>
          store.consume({
            key,
            limit: 5,
            now: 1_000,
            windowMs: 1_000,
          })
        )
      )

      expect(results).toEqual(
        keys.map(() => ({
          allowed: true,
          remaining: 4,
          resetAt: 2_000,
        }))
      )
      await expect(
        dbClient.pool.query<{ count: number; key: string }>(
          `
            select "key", "count"
            from "ingress_rate_limit"
            where "key" = any($1)
            order by "key"
          `,
          [keys]
        )
      ).resolves.toMatchObject({
        rows: [...keys].sort().map((key) => ({ count: 1, key })),
      })
    } finally {
      await dbClient.pool.query('delete from "ingress_rate_limit" where "key" = any($1)', [keys])
    }
  })
})
