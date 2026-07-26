import { Cause, Effect, Exit } from "effect"

export function runSyncEffectOrThrow<A, E extends Error>(effect: Effect.Effect<A, E>): A {
  return unwrapExitOrThrow(Effect.runSyncExit(effect))
}

export async function runPromiseEffectOrThrow<A, E extends Error>(
  effect: Effect.Effect<A, E>
): Promise<A> {
  return unwrapExitOrThrow(await Effect.runPromiseExit(effect))
}

function unwrapExitOrThrow<A, E>(exit: Exit.Exit<A, E>): A {
  if (Exit.isSuccess(exit)) {
    return exit.value
  }

  const failedReason = exit.cause.reasons.find(Cause.isFailReason)

  if (failedReason) {
    throw normalizeEffectThrownValue(failedReason.error)
  }

  const defectReason = exit.cause.reasons.find(Cause.isDieReason)

  if (defectReason) {
    throw normalizeEffectThrownValue(defectReason.defect)
  }

  throw new Error(Cause.pretty(exit.cause))
}

function normalizeEffectThrownValue(value: unknown): Error {
  return value instanceof Error
    ? value
    : new Error("Effect terminated with a non-Error value.", { cause: value })
}
