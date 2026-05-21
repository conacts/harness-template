import { Cause, Effect, Exit } from "effect"

export function runSyncEffectOrThrow<A, E>(effect: Effect.Effect<A, E>): A {
  return unwrapExitOrThrow(Effect.runSyncExit(effect))
}

export async function runPromiseEffectOrThrow<A, E>(effect: Effect.Effect<A, E>): Promise<A> {
  return unwrapExitOrThrow(await Effect.runPromiseExit(effect))
}

function unwrapExitOrThrow<A, E>(exit: Exit.Exit<A, E>): A {
  if (Exit.isSuccess(exit)) {
    return exit.value
  }

  const failedReason = exit.cause.reasons.find(Cause.isFailReason)

  if (failedReason) {
    throw failedReason.error
  }

  const defectReason = exit.cause.reasons.find(Cause.isDieReason)

  if (defectReason) {
    throw defectReason.defect
  }

  throw new Error(Cause.pretty(exit.cause))
}
