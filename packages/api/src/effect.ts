import { Effect } from "effect"

type EffectResult<A, E> =
  | {
      readonly error: E
      readonly ok: false
    }
  | {
      readonly ok: true
      readonly value: A
    }

export async function runPromiseEffectOrThrow<A, E>(effect: Effect.Effect<A, E>): Promise<A> {
  const result = await Effect.runPromise(
    Effect.match(effect, {
      onFailure: (error): EffectResult<A, E> => ({
        error,
        ok: false,
      }),
      onSuccess: (value): EffectResult<A, E> => ({
        ok: true,
        value,
      }),
    })
  )

  if (!result.ok) {
    throw result.error
  }

  return result.value
}
