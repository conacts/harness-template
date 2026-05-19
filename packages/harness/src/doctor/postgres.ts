import fs from "node:fs"
import path from "node:path"

import pg from "pg"

import { redactUrl } from "../env.js"
import {
  type MigrationDoctorReport,
  type MigrationDoctorStatus,
  type PostgresConnectionReport,
  type PostgresDoctorStatus,
} from "./types.js"
import { getErrorCode, isPostgresUrl } from "./utils.js"

const { Client } = pg

export async function checkDrizzleMigrations(options: {
  databaseUrl: string
  repoRoot: string
}): Promise<MigrationDoctorReport> {
  const expected = readExpectedDrizzleMigrations(options.repoRoot)

  if (!expected.ok) {
    return {
      appliedCount: null,
      current: false,
      error: expected.error,
      expectedCount: null,
      latestAppliedAt: null,
      latestExpectedAt: null,
      status: "missing-journal",
    }
  }

  if (!isPostgresUrl(options.databaseUrl)) {
    return {
      appliedCount: null,
      current: false,
      error: "DATABASE_URL must be a valid postgres:// or postgresql:// URL.",
      expectedCount: expected.count,
      latestAppliedAt: null,
      latestExpectedAt: expected.latestCreatedAt,
      status: "unreachable",
    }
  }

  const client = new Client({
    connectionString: options.databaseUrl,
    connectionTimeoutMillis: 2000,
  })

  try {
    await client.connect()
    const result = await client.query<{
      applied_count: string
      latest_applied_at: string | null
    }>(
      [
        "select",
        "count(*)::text as applied_count,",
        "max(created_at)::text as latest_applied_at",
        "from public.__drizzle_migrations",
      ].join(" ")
    )
    const row = result.rows[0]
    const appliedCount = row ? Number(row.applied_count) : 0
    const latestAppliedAt = row?.latest_applied_at ? Number(row.latest_applied_at) : null
    const current = appliedCount === expected.count && latestAppliedAt === expected.latestCreatedAt

    return {
      appliedCount,
      current,
      error: null,
      expectedCount: expected.count,
      latestAppliedAt,
      latestExpectedAt: expected.latestCreatedAt,
      status: current ? "current" : appliedCount > expected.count ? "ahead" : "pending",
    }
  } catch (error) {
    const code = getErrorCode(error)

    return {
      appliedCount: null,
      current: false,
      error: formatPostgresError(error, options.databaseUrl),
      expectedCount: expected.count,
      latestAppliedAt: null,
      latestExpectedAt: expected.latestCreatedAt,
      status: code === "42P01" ? "missing-table" : classifyMigrationError(error),
    }
  } finally {
    await client.end().catch(() => undefined)
  }
}

export async function checkPostgresConnection(
  databaseUrl: string
): Promise<PostgresConnectionReport> {
  if (!isPostgresUrl(databaseUrl)) {
    return {
      error: "DATABASE_URL must be a valid postgres:// or postgresql:// URL.",
      reachable: false,
      status: "invalid-url",
    }
  }

  const client = new Client({
    connectionString: databaseUrl,
    connectionTimeoutMillis: 2000,
  })

  try {
    await client.connect()
    await client.query("select 1")

    return {
      error: null,
      reachable: true,
      status: "connected",
    }
  } catch (error) {
    return {
      error: formatPostgresError(error, databaseUrl),
      reachable: false,
      status: classifyPostgresError(error),
    }
  } finally {
    await client.end().catch(() => undefined)
  }
}

export function classifyPostgresError(error: unknown): PostgresDoctorStatus {
  const code = getErrorCode(error)

  if (code === "3D000") {
    return "missing-database"
  }

  if (
    code === "ECONNREFUSED" ||
    code === "ENOTFOUND" ||
    code === "ETIMEDOUT" ||
    code === "EHOSTUNREACH"
  ) {
    return "unreachable"
  }

  return "unknown-error"
}

function classifyMigrationError(error: unknown): MigrationDoctorStatus {
  const postgresStatus = classifyPostgresError(error)

  return postgresStatus === "unreachable" ||
    postgresStatus === "missing-database" ||
    postgresStatus === "invalid-url"
    ? "unreachable"
    : "unknown-error"
}

function formatPostgresError(error: unknown, databaseUrl: string): string {
  const message = error instanceof Error ? error.message : String(error)

  return message.replaceAll(databaseUrl, redactUrl(databaseUrl))
}

type ExpectedDrizzleMigrationsResult =
  | {
      count: number
      latestCreatedAt: number | null
      ok: true
    }
  | {
      error: string
      ok: false
    }

function readExpectedDrizzleMigrations(repoRoot: string): ExpectedDrizzleMigrationsResult {
  const journalPath = path.join(repoRoot, "packages", "db", "migrations", "meta", "_journal.json")

  try {
    const journal = JSON.parse(fs.readFileSync(journalPath, "utf8")) as unknown

    if (
      typeof journal !== "object" ||
      journal === null ||
      !Array.isArray((journal as { entries?: unknown }).entries)
    ) {
      return {
        error: `Drizzle migration journal is invalid at ${journalPath}.`,
        ok: false,
      }
    }

    const entries = (journal as { entries: unknown[] }).entries
    const createdAtValues = entries.map((entry) => {
      if (
        typeof entry !== "object" ||
        entry === null ||
        typeof (entry as { when?: unknown }).when !== "number"
      ) {
        throw new Error(`Drizzle migration journal is invalid at ${journalPath}.`)
      }

      return (entry as { when: number }).when
    })

    return {
      count: entries.length,
      latestCreatedAt: createdAtValues.length > 0 ? Math.max(...createdAtValues) : null,
      ok: true,
    }
  } catch (error) {
    return {
      error: error instanceof Error ? error.message : String(error),
      ok: false,
    }
  }
}
