import { drizzle } from "drizzle-orm/node-postgres"
import pg from "pg"

import { env } from "./env.js"
import * as schema from "./schema/index.js"

const { Pool } = pg
const databasePoolMax = 5
const databaseConnectionTimeoutMillis = 10_000
const databaseIdleTimeoutMillis = 60_000

type DatabaseGlobal = {
  db?: ReturnType<typeof drizzle<typeof schema>>
  pool?: pg.Pool
}

const globalForDatabase = globalThis as typeof globalThis & {
  __harnessDatabase?: DatabaseGlobal
}

const databaseGlobal = (globalForDatabase.__harnessDatabase ??= {})

export const pool =
  databaseGlobal.pool ??
  new Pool({
    connectionTimeoutMillis: databaseConnectionTimeoutMillis,
    connectionString: env.DATABASE_URL,
    idleTimeoutMillis: databaseIdleTimeoutMillis,
    max: databasePoolMax,
  })

export const db =
  databaseGlobal.db ??
  drizzle(pool, {
    schema,
  })

if (process.env.NODE_ENV !== "production") {
  databaseGlobal.pool = pool
  databaseGlobal.db = db
}
