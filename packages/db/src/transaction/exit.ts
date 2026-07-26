import { Cause, Exit } from "effect"

export function unwrapTransactionExitOrThrow<A, E>(
  exit: Exit.Exit<A, E>,
  createFailure: (error: E) => Error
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
    throw normalizeTransactionDefect(defectReason.defect)
  }

  throw new Error(Cause.pretty(exit.cause))
}

function normalizeTransactionDefect(defect: unknown): Error {
  return defect instanceof Error
    ? defect
    : new Error("Transaction Effect terminated with a non-Error defect.", { cause: defect })
}
