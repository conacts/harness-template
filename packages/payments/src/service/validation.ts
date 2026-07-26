import { Effect } from "effect"

import { PaymentsInputError } from "../errors.js"

export function normalizeRequiredTextEffect(
  field: string,
  value: string
): Effect.Effect<string, PaymentsInputError> {
  const normalized = value.trim()

  if (!normalized) {
    return Effect.fail(
      new PaymentsInputError({
        field,
        message: `${field} is required.`,
      })
    )
  }

  return Effect.succeed(normalized)
}

export function normalizeRequiredUrlEffect(
  field: string,
  value: string
): Effect.Effect<string, PaymentsInputError> {
  return Effect.gen(function* () {
    const normalized = yield* normalizeRequiredTextEffect(field, value)

    try {
      return new URL(normalized).toString()
    } catch {
      return yield* Effect.fail(
        new PaymentsInputError({
          field,
          message: `${field} must be an absolute URL.`,
        })
      )
    }
  })
}

export function normalizeOptionalText(value: string | null | undefined): string | null {
  const normalized = value?.trim() ?? ""

  return normalized.length > 0 ? normalized : null
}

export function normalizeOptionalTextIfPresent(
  value: string | null | undefined
): string | null | undefined {
  return value === undefined ? undefined : normalizeOptionalText(value)
}
