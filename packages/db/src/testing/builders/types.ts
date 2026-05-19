import type { db as databaseClient } from "../../client.js"

export type EntityRef = string | { id: string }
export type TestDatabase = typeof databaseClient
