import type { db as databaseClient } from "../client.js"

export type DatabaseExecutor<TTransaction = unknown> = {
  readonly transaction: <A>(callback: (transaction: TTransaction) => Promise<A>) => Promise<A>
}

export type DatabaseTransactionExecutor<TDatabase> =
  TDatabase extends DatabaseExecutor<infer TTransaction> ? TTransaction : never

export type DefaultDatabaseExecutor = typeof databaseClient
export type DefaultDatabaseTransaction = DatabaseTransactionExecutor<DefaultDatabaseExecutor>
export type DatabaseRepositoryExecutor = Pick<
  DefaultDatabaseExecutor,
  "delete" | "insert" | "select" | "update"
>
