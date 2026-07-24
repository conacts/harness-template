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
    const store = await createPostgresIngressRateLimitStore()

    try {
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
        dbClient.pool.query<{ count: number; window_started_at: string }>(
          `
            select "count", "window_started_at"
            from "ingress_rate_limit"
            where "key" = $1
          `,
          [key]
        )
      ).resolves.toMatchObject({
        rows: [{ count: 20, window_started_at: "1000" }],
      })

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
      await dbClient.pool.query('delete from "ingress_rate_limit" where "key" = $1', [key])
    }
  })
})
