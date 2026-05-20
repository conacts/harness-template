import { Result, type Result as ResultType } from "better-result"
import { Effect } from "effect"

export function runSyncEffectAsResult<A, E>(effect: Effect.Effect<A, E>): ResultType<A, E> {
  return Effect.runSync(
    Effect.match(effect, {
      onFailure: (error): ResultType<A, E> => Result.err(error),
      onSuccess: (value): ResultType<A, E> => Result.ok(value),
    })
  )
}

export function runSyncEffectOrThrow<A, E>(effect: Effect.Effect<A, E>): A {
  const result = runSyncEffectAsResult(effect)

  if (Result.isError(result)) {
    throw result.error
  }

  return result.value
}

export async function runPromiseEffectAsResult<A, E>(
  effect: Effect.Effect<A, E>
): Promise<ResultType<A, E>> {
  return Effect.runPromise(
    Effect.match(effect, {
      onFailure: (error): ResultType<A, E> => Result.err(error),
      onSuccess: (value): ResultType<A, E> => Result.ok(value),
    })
  )
}

export async function runPromiseEffectOrThrow<A, E>(effect: Effect.Effect<A, E>): Promise<A> {
  const result = await runPromiseEffectAsResult(effect)

  if (Result.isError(result)) {
    throw result.error
  }

  return result.value
}
