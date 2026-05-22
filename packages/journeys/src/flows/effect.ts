import { Effect } from "effect"

import { isJourneyError, JourneySetupError, type JourneyError } from "../errors.js"

export function runJourneyStepEffect<A>(
  operation: string,
  step: () => Promise<A>
): Effect.Effect<A, JourneyError> {
  return Effect.tryPromise({
    try: step,
    catch: (cause) =>
      isJourneyError(cause)
        ? cause
        : new JourneySetupError({
            cause,
            operation,
          }),
  })
}
