import { describe, expect, it } from "vitest"

import { resolveVercelDatabaseMigration } from "./vercel-database-migration.js"

describe("resolveVercelDatabaseMigration", () => {
  it("keeps ordinary local builds database-free", () => {
    expect(resolveVercelDatabaseMigration({})).toEqual({ kind: "skip" })
  })

  it("keeps Vercel output simulations database-free without a hosted environment", () => {
    expect(resolveVercelDatabaseMigration({ VERCEL: "1" })).toEqual({ kind: "skip" })
  })

  it.each(["preview", "production"] as const)(
    "requires a database for Vercel %s deployments",
    (vercelEnvironment) => {
      expect(() =>
        resolveVercelDatabaseMigration({
          VERCEL: "1",
          VERCEL_ENV: vercelEnvironment,
        })
      ).toThrow(`Vercel ${vercelEnvironment} deployment requires DATABASE_URL`)
    }
  )

  it.each(["preview", "production"] as const)(
    "runs migrations for Vercel %s deployments with a database",
    (vercelEnvironment) => {
      expect(
        resolveVercelDatabaseMigration({
          DATABASE_URL: "postgresql://database.example/harness",
          VERCEL: "1",
          VERCEL_ENV: vercelEnvironment,
        })
      ).toEqual({
        environment: vercelEnvironment,
        kind: "migrate",
      })
    }
  )

  it("does not run hosted migrations for Vercel development", () => {
    expect(
      resolveVercelDatabaseMigration({
        VERCEL: "1",
        VERCEL_ENV: "development",
      })
    ).toEqual({ kind: "skip" })
  })
})
