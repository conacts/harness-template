import { Cause, Exit } from "effect"

export function unwrapTransactionExitOrThrow<A, E>(
  exit: Exit.Exit<A, E>,
  createFailure: (error: E) => unknown
): A {
  if (Exit.isSuccess(exit)) {
    return exit.value
  }

  const failedReason = exit.cause.reasons.find(Cause.isFailReason)

  if (failedReason) {
    throw createFailure(failedReason.error)
  }

  const defectReason = exit.cause.reasons.find(Cause.isDieReason)

  if (defectReason) {
    throw defectReason.defect
  }

  throw new Error(Cause.pretty(exit.cause))
}
