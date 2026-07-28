import { Effect } from "effect"

import { decodeRecordEffect, readStringFieldEffect } from "../assertions.js"
import { JourneyAssertionError, JourneyHttpError, type JourneyError } from "../errors.js"
import { runJourneyStepEffect } from "./effect.js"

export type ExpectedJourneyApiFailure = {
  readonly code: string
  readonly status: number
}

export type ExpectRejectedJourneyStepOptions<A> = {
  readonly onUnexpectedSuccess?: (actual: A) => void
}

export function expectRejectedJourneyStepEffect<A>(
  operation: string,
  step: () => Promise<A>,
  options: ExpectRejectedJourneyStepOptions<A> = {}
): Effect.Effect<JourneyError, JourneyError> {
  return runJourneyStepEffect(operation, step).pipe(
    Effect.matchEffect({
      onFailure: (error) => Effect.succeed(error),
      onSuccess: (actual) =>
        Effect.sync(() => {
          options.onUnexpectedSuccess?.(actual)
        }).pipe(
          Effect.andThen(
            Effect.fail(
              new JourneyAssertionError({
                actual,
                expectation: "failed journey step",
                label: operation,
              })
            )
          )
        ),
    })
  )
}

export function expectJourneyApiFailureEffect(
  error: JourneyError,
  input: {
    readonly code: string
    readonly error?: string
    readonly label: string
    readonly status: number
  }
): Effect.Effect<ExpectedJourneyApiFailure, JourneyError> {
  return Effect.gen(function* () {
    if (!(error instanceof JourneyHttpError)) {
      return yield* Effect.fail(
        new JourneyAssertionError({
          actual: error,
          expectation: `HTTP ${input.status} response`,
          label: input.label,
        })
      )
    }

    if (error.status !== input.status) {
      return yield* Effect.fail(
        new JourneyAssertionError({
          actual: error.status,
          expectation: `HTTP ${input.status}`,
          label: input.label,
        })
      )
    }

    const body = yield* Effect.try({
      try: (): unknown => JSON.parse(error.body),
      catch: (cause) =>
        new JourneyAssertionError({
          actual: cause,
          expectation: "JSON error body",
          label: input.label,
        }),
    })
    const record = yield* decodeRecordEffect(body, input.label)
    const code = yield* readStringFieldEffect(record, "code", input.label)

    if (code !== input.code) {
      return yield* Effect.fail(
        new JourneyAssertionError({
          actual: code,
          expectation: input.code,
          label: input.label,
        })
      )
    }

    if (input.error !== undefined && input.error.length > 0) {
      const errorMessage = yield* readStringFieldEffect(record, "error", input.label)

      if (errorMessage !== input.error) {
        return yield* Effect.fail(
          new JourneyAssertionError({
            actual: errorMessage,
            expectation: input.error,
            label: input.label,
          })
        )
      }
    }

    return {
      code,
      status: error.status,
    }
  })
}
