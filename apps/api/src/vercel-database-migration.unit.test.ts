import { readFileSync } from "node:fs"

import { describe, expect, it } from "vitest"
import { z } from "zod"

import { resolveVercelDatabaseMigration } from "./vercel-database-migration.js"

const packageManifestSchema = z.object({
  scripts: z.record(z.string(), z.string()),
})

const vercelConfigurationSchema = z.object({
  buildCommand: z.string(),
})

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

describe("Vercel database migration build boundary", () => {
  it("builds the complete artifact before running the uncached hosted migration step", () => {
    const packageManifest = packageManifestSchema.parse(
      JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"))
    )
    const vercelConfiguration = vercelConfigurationSchema.parse(
      JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"))
    )

    expect(packageManifest.scripts.build).not.toContain("migrate-vercel-database")
    expect(packageManifest.scripts["db:migrate:vercel"]).toBe(
      "node --import tsx scripts/migrate-vercel-database.ts"
    )
    expect(vercelConfiguration.buildCommand).toBe("pnpm build && pnpm db:migrate:vercel")
  })
})
