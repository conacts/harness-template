import { Cause, Effect, Exit } from "effect"

import type { db as databaseClient } from "./client.js"
import { DatabaseTransactionError } from "./errors.js"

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

export function runDatabaseTransactionEffect<A, E, R>(
  run: (transaction: DefaultDatabaseTransaction) => Effect.Effect<A, E, R>
): Effect.Effect<A, E | DatabaseTransactionError, R> {
  return Effect.gen(function* () {
    const { db } = yield* Effect.tryPromise({
      try: () => import("./client.js"),
      catch: (cause) =>
        new DatabaseTransactionError({
          cause,
          operation: "loadDefaultDatabase",
        }),
    })

    return yield* runDatabaseTransactionWithEffect(db, run)
  })
}

export function runDatabaseTransactionWithEffect<TTransaction, A, E, R>(
  database: DatabaseExecutor<TTransaction>,
  run: (transaction: TTransaction) => Effect.Effect<A, E, R>
): Effect.Effect<A, E | DatabaseTransactionError, R> {
  class TransactionEffectFailure {
    constructor(readonly error: E) {}
  }

  return Effect.gen(function* () {
    const context = yield* Effect.context<R>()

    return yield* Effect.tryPromise({
      try: () =>
        database.transaction(async (transaction) => {
          const exit = yieldEffectExitOrThrow(
            await Effect.runPromiseExit(Effect.provide(run(transaction), context))
          )

          return exit
        }),
      catch: (cause) => {
        if (cause instanceof TransactionEffectFailure) {
          return cause.error
        }

        return new DatabaseTransactionError({
          cause,
          operation: "runDatabaseTransaction",
        })
      },
    })
  })

  function yieldEffectExitOrThrow(exit: Exit.Exit<A, E>): A {
    if (Exit.isSuccess(exit)) {
      return exit.value
    }

    const failedReason = exit.cause.reasons.find(Cause.isFailReason)

    if (failedReason) {
      throw new TransactionEffectFailure(failedReason.error)
    }

    const defectReason = exit.cause.reasons.find(Cause.isDieReason)

    if (defectReason) {
      throw defectReason.defect
    }

    throw new Error(Cause.pretty(exit.cause))
  }
}
