import { Effect } from "effect"

import { DatabaseTransactionError } from "../errors.js"
import { unwrapTransactionExitOrThrow } from "./exit.js"
import type { DatabaseExecutor, DefaultDatabaseTransaction } from "./types.js"

export function runDatabaseTransactionEffect<A, E, R>(
  run: (transaction: DefaultDatabaseTransaction) => Effect.Effect<A, E, R>
): Effect.Effect<A, E | DatabaseTransactionError, R> {
  return Effect.gen(function* () {
    const { db } = yield* Effect.tryPromise({
      try: () => import("../client.js"),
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
  class TransactionEffectFailure extends Error {
    constructor(readonly error: E) {
      super("Transaction Effect failed.")
    }
  }

  return Effect.gen(function* () {
    const context = yield* Effect.context<R>()

    return yield* Effect.tryPromise({
      try: () =>
        database.transaction(async (transaction) =>
          unwrapTransactionExitOrThrow(
            await Effect.runPromiseExit(Effect.provide(run(transaction), context)),
            (error) => new TransactionEffectFailure(error)
          )
        ),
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
}
