import { drizzle } from "drizzle-orm/node-postgres"
import pg from "pg"

import { env } from "./env.js"
import * as schema from "./schema/index.js"

const { Pool } = pg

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
    connectionString: env.DATABASE_URL,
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
