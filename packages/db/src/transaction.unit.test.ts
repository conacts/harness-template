import { Cause, Effect, Exit, Schema } from "effect"
import { describe, expect, it } from "vitest"

import { DatabaseTransactionError } from "./errors.js"
import { runDatabaseTransactionWithEffect, type DatabaseExecutor } from "./transaction/index.js"

class TestTransactionFailure extends Schema.TaggedErrorClass<TestTransactionFailure>()(
  "TestTransactionFailure",
  {
    id: Schema.String,
    message: Schema.String,
  }
) {
  constructor(args: { readonly id: string }) {
    super({
      ...args,
      message: "Test transaction failure.",
    })
  }
}

type TestTransaction = {
  readonly id: string
}

describe("database transaction helpers", () => {
  it("commits when the transaction effect succeeds", async () => {
    const database = createFakeTransactionDatabase({
      id: "tx_1",
    })

    const result = await Effect.runPromise(
      runDatabaseTransactionWithEffect(database, (transaction) =>
        Effect.succeed(`committed:${transaction.id}`)
      )
    )

    expect(result).toBe("committed:tx_1")
    expect(database.calls).toBe(1)
    expect(database.commits).toBe(1)
    expect(database.rollbacks).toBe(0)
  })

  it("rolls back and preserves typed failures when the transaction effect fails", async () => {
    const database = createFakeTransactionDatabase({
      id: "tx_1",
    })
    const failure = new TestTransactionFailure({
      id: "expected",
    })

    const exit = await Effect.runPromiseExit(
      runDatabaseTransactionWithEffect(database, () => Effect.fail(failure))
    )

    expect(Exit.isFailure(exit)).toBe(true)
    expect(findFailedError(exit)).toBe(failure)
    expect(database.calls).toBe(1)
    expect(database.commits).toBe(0)
    expect(database.rollbacks).toBe(1)
  })

  it("rolls back and preserves an undefined typed failure", async () => {
    const database = createFakeTransactionDatabase({
      id: "tx_1",
    })

    const exit = await Effect.runPromiseExit(
      runDatabaseTransactionWithEffect(database, () => Effect.fail(undefined))
    )

    expect(Exit.isFailure(exit)).toBe(true)
    expect(findFailedError(exit)).toBeUndefined()
    expect(database.calls).toBe(1)
    expect(database.commits).toBe(0)
    expect(database.rollbacks).toBe(1)
  })

  it("maps transaction wrapper failures to a database transaction error", async () => {
    const cause = new Error("database unavailable")
    const database = createFakeTransactionDatabase(
      {
        id: "tx_1",
      },
      cause
    )

    const exit = await Effect.runPromiseExit(
      runDatabaseTransactionWithEffect(database, () => Effect.succeed("unreachable"))
    )
    const error = findFailedError(exit)

    expect(error).toBeInstanceOf(DatabaseTransactionError)
    expect(error).toEqual(
      expect.objectContaining({
        cause,
        operation: "runDatabaseTransaction",
      })
    )

    expect(database.calls).toBe(1)
    expect(database.commits).toBe(0)
    expect(database.rollbacks).toBe(0)
  })
})

function createFakeTransactionDatabase(
  transaction: TestTransaction,
  failBeforeCallback?: Error
): DatabaseExecutor<TestTransaction> & {
  readonly calls: number
  readonly commits: number
  readonly rollbacks: number
} {
  let calls = 0
  let commits = 0
  let rollbacks = 0

  return {
    get calls() {
      return calls
    },
    get commits() {
      return commits
    },
    get rollbacks() {
      return rollbacks
    },
    async transaction(callback) {
      calls += 1

      if (failBeforeCallback) {
        throw failBeforeCallback
      }

      try {
        const result = await callback(transaction)
        commits += 1
        return result
      } catch (cause) {
        rollbacks += 1
        throw cause instanceof Error
          ? cause
          : new Error("Transaction callback rejected with a non-Error value.", { cause })
      }
    },
  }
}

function findFailedError(exit: Exit.Exit<unknown, unknown>): unknown {
  if (Exit.isSuccess(exit)) {
    return undefined
  }

  return exit.cause.reasons.find(Cause.isFailReason)?.error
}
