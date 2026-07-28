import { Effect } from "effect"

import { ConnectorsRepositoryError } from "../../errors.js"

export function requireSingleRecord<T>(
  rows: readonly T[],
  args: {
    readonly message: string
    readonly operation: string
  }
): Effect.Effect<T, ConnectorsRepositoryError> {
  const row = rows[0]

  if (row === undefined) {
    return Effect.fail(
      new ConnectorsRepositoryError({
        cause: new Error(args.message),
        operation: args.operation,
      })
    )
  }

  return Effect.succeed(row)
}
