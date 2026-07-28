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
  const transactionFailures = new Map<Error, { readonly error: E }>()

  return Effect.gen(function* () {
    const context = yield* Effect.context<R>()

    return yield* Effect.tryPromise<A, E | DatabaseTransactionError>({
      try: () =>
        database.transaction(async (transaction) =>
          unwrapTransactionExitOrThrow(
            await Effect.runPromiseExit(Effect.provide(run(transaction), context)),
            (error) => {
              const failure = new Error("Transaction Effect failed.")
              transactionFailures.set(failure, { error })

              return failure
            }
          )
        ),
      catch: (cause) => {
        if (cause instanceof Error) {
          const transactionFailure = transactionFailures.get(cause)

          if (transactionFailure !== undefined) {
            return transactionFailure.error
          }
        }

        return new DatabaseTransactionError({
          cause,
          operation: "runDatabaseTransaction",
        })
      },
    })
  })
}
