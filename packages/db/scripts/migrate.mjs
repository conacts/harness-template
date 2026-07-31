import { fileURLToPath } from "node:url"

import { drizzle } from "drizzle-orm/node-postgres"
import { migrate } from "drizzle-orm/node-postgres/migrator"
import pg from "pg"

// oxlint-disable-next-line node/no-process-env -- this migration job is the process edge.
const databaseUrl = process.env.DATABASE_URL

if (databaseUrl === undefined || databaseUrl.length === 0) {
  throw new Error("DATABASE_URL is required to run database migrations.")
}

let parsedDatabaseUrl

try {
  parsedDatabaseUrl = new URL(databaseUrl)
} catch {
  throw new Error("DATABASE_URL must be a valid Postgres connection string.")
}

if (!["postgres:", "postgresql:"].includes(parsedDatabaseUrl.protocol)) {
  throw new Error("DATABASE_URL must be a Postgres connection string.")
}

const pool = new pg.Pool({
  connectionString: databaseUrl,
  connectionTimeoutMillis: 10_000,
  idleTimeoutMillis: 10_000,
  max: 1,
})

/**
 * @param {string} message
 * @returns {string}
 */
const redactDatabaseCredentials = (message) => {
  let redacted = message.replaceAll(databaseUrl, "[REDACTED_DATABASE_URL]")

  if (parsedDatabaseUrl.password.length > 0) {
    redacted = redacted.replaceAll(parsedDatabaseUrl.password, "[REDACTED_PASSWORD]")
  }

  return redacted
}

try {
  await migrate(drizzle(pool), {
    migrationsFolder: fileURLToPath(new URL("../migrations", import.meta.url)),
    migrationsSchema: "public",
    migrationsTable: "__drizzle_migrations",
  })
  console.log("Database migrations are current.")
} catch (error) {
  const message =
    error instanceof Error ? redactDatabaseCredentials(error.message) : "Unknown migration error."

  console.error(`Database migration failed: ${message}`)
  process.exitCode = 1
} finally {
  await pool.end()
}
