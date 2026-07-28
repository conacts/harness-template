import path from "node:path"

import { Effect } from "effect"

import { redactUrl } from "../env.js"
import { HarnessFileSystem, HarnessPostgres, provideHarnessPlatform } from "../platform.js"
import { isLocalPostgresHost } from "../postgres-url.js"
import type {
  MigrationDoctorReport,
  MigrationDoctorStatus,
  PostgresConnectionReport,
  PostgresDoctorStatus,
} from "./types.js"
import { getErrorCode, isPostgresUrl } from "./utils.js"

export async function checkDrizzleMigrations(options: {
  databaseUrl: string
  repoRoot: string
}): Promise<MigrationDoctorReport> {
  return Effect.runPromise(provideHarnessPlatform(checkDrizzleMigrationsEffect(options)))
}

export const checkDrizzleMigrationsEffect = Effect.fn("harness.doctor.checkDrizzleMigrations")(
  function* (options: { databaseUrl: string; repoRoot: string }) {
    const expected = yield* readExpectedDrizzleMigrationsEffect(options.repoRoot)

    if (!expected.ok) {
      const report: MigrationDoctorReport = {
        appliedCount: null,
        current: false,
        error: expected.error,
        expectedCount: null,
        latestAppliedAt: null,
        latestExpectedAt: null,
        status: "missing-journal",
      }

      return report
    }

    if (!isPostgresUrl(options.databaseUrl)) {
      const report: MigrationDoctorReport = {
        appliedCount: null,
        current: false,
        error: "DATABASE_URL must be a valid postgres:// or postgresql:// URL.",
        expectedCount: expected.count,
        latestAppliedAt: null,
        latestExpectedAt: expected.latestCreatedAt,
        status: "unreachable",
      }

      return report
    }

    const localUrl = validateLocalPostgresDoctorUrl(options.databaseUrl)

    if (!localUrl.ok) {
      const report: MigrationDoctorReport = {
        appliedCount: null,
        current: false,
        error: localUrl.error,
        expectedCount: expected.count,
        latestAppliedAt: null,
        latestExpectedAt: expected.latestCreatedAt,
        status: "unreachable",
      }

      return report
    }

    const postgres = yield* HarnessPostgres
    const result = yield* postgres
      .query<{
        applied_count: string
        latest_applied_at: string | null
      }>({
        databaseUrl: options.databaseUrl,
        query: [
          "select",
          "count(*)::text as applied_count,",
          "max(created_at)::text as latest_applied_at",
          "from public.__drizzle_migrations",
        ].join(" "),
      })
      .pipe(
        Effect.match({
          onFailure: operationFailure,
          onSuccess: operationSuccess,
        })
      )

    if (!result.ok) {
      const code = getErrorCode(result.error.cause)

      const report: MigrationDoctorReport = {
        appliedCount: null,
        current: false,
        error: formatPostgresError(result.error.cause, options.databaseUrl),
        expectedCount: expected.count,
        latestAppliedAt: null,
        latestExpectedAt: expected.latestCreatedAt,
        status: code === "42P01" ? "missing-table" : classifyMigrationError(result.error.cause),
      }

      return report
    }

    const row = result.value[0]
    const appliedCount = row ? Number(row.applied_count) : 0
    const latestAppliedAt =
      row?.latest_applied_at !== undefined &&
      row.latest_applied_at !== null &&
      row.latest_applied_at.length > 0
        ? Number(row.latest_applied_at)
        : null
    const current = appliedCount === expected.count && latestAppliedAt === expected.latestCreatedAt

    const report: MigrationDoctorReport = {
      appliedCount,
      current,
      error: null,
      expectedCount: expected.count,
      latestAppliedAt,
      latestExpectedAt: expected.latestCreatedAt,
      status: current ? "current" : appliedCount > expected.count ? "ahead" : "pending",
    }

    return report
  }
)

export async function checkPostgresConnection(
  databaseUrl: string
): Promise<PostgresConnectionReport> {
  return Effect.runPromise(provideHarnessPlatform(checkPostgresConnectionEffect(databaseUrl)))
}

export const checkPostgresConnectionEffect = Effect.fn("harness.doctor.checkPostgresConnection")(
  function* (databaseUrl: string) {
    if (!isPostgresUrl(databaseUrl)) {
      const report: PostgresConnectionReport = {
        error: "DATABASE_URL must be a valid postgres:// or postgresql:// URL.",
        reachable: false,
        status: "invalid-url",
      }

      return report
    }

    const localUrl = validateLocalPostgresDoctorUrl(databaseUrl)

    if (!localUrl.ok) {
      const report: PostgresConnectionReport = {
        error: localUrl.error,
        reachable: false,
        status: "invalid-url",
      }

      return report
    }

    const postgres = yield* HarnessPostgres
    const result = yield* postgres.ping({ databaseUrl }).pipe(
      Effect.match({
        onFailure: operationFailure,
        onSuccess: operationSuccess,
      })
    )

    if (!result.ok) {
      const report: PostgresConnectionReport = {
        error: formatPostgresError(result.error.cause, databaseUrl),
        reachable: false,
        status: classifyPostgresError(result.error.cause),
      }

      return report
    }

    const report: PostgresConnectionReport = {
      error: null,
      reachable: true,
      status: "connected",
    }

    return report
  }
)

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

function validateLocalPostgresDoctorUrl(
  databaseUrl: string
): { readonly ok: true } | { readonly error: string; readonly ok: false } {
  const url = new URL(databaseUrl)

  if (isLocalPostgresHost(url.hostname)) {
    return {
      ok: true,
    }
  }

  return {
    error: `DATABASE_URL host must be local for harness doctor checks. Received: ${url.hostname}.`,
    ok: false,
  }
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

const readExpectedDrizzleMigrationsEffect = Effect.fn(
  "harness.doctor.readExpectedDrizzleMigrations"
)(function* (repoRoot: string) {
  const fs = yield* HarnessFileSystem
  const journalPath = path.join(repoRoot, "packages", "db", "migrations", "meta", "_journal.json")
  const journalFile = yield* fs
    .readText(journalPath, {
      operation: "Reading Drizzle migration journal",
    })
    .pipe(
      Effect.match({
        onFailure: operationFailure,
        onSuccess: operationSuccess,
      })
    )

  if (!journalFile.ok) {
    const result: ExpectedDrizzleMigrationsResult = {
      error: journalFile.error.message,
      ok: false,
    }

    return result
  }

  try {
    const journal = JSON.parse(journalFile.value) as unknown

    if (!isUnknownRecord(journal) || !Array.isArray(journal.entries)) {
      const result: ExpectedDrizzleMigrationsResult = {
        error: `Drizzle migration journal is invalid at ${journalPath}.`,
        ok: false,
      }

      return result
    }

    const entries: unknown[] = journal.entries
    const createdAtValues = entries.map((entry) => {
      if (!isUnknownRecord(entry) || typeof entry.when !== "number") {
        throw new Error(`Drizzle migration journal is invalid at ${journalPath}.`)
      }

      return entry.when
    })

    const result: ExpectedDrizzleMigrationsResult = {
      count: entries.length,
      latestCreatedAt: createdAtValues.length > 0 ? Math.max(...createdAtValues) : null,
      ok: true,
    }

    return result
  } catch (error) {
    const result: ExpectedDrizzleMigrationsResult = {
      error: error instanceof Error ? error.message : String(error),
      ok: false,
    }

    return result
  }
})

type OperationResult<Value, Error> =
  | {
      readonly ok: false
      readonly error: Error
    }
  | {
      readonly ok: true
      readonly value: Value
    }

function operationFailure<Error>(error: Error): OperationResult<never, Error> {
  return {
    error,
    ok: false,
  }
}

function isUnknownRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function operationSuccess<Value>(value: Value): OperationResult<Value, never> {
  return {
    ok: true,
    value,
  }
}
