import { Effect } from "effect"

import { JourneyDecodeError } from "./errors.js"

export type JsonRecord = Readonly<Record<string, unknown>>

type DecodeFailureInput = {
  readonly actual: unknown
  readonly expectation: string
  readonly field?: string | null
  readonly label: string
}

export function decodeRecordEffect(
  value: unknown,
  label: string
): Effect.Effect<JsonRecord, JourneyDecodeError> {
  if (isJsonRecord(value)) {
    return Effect.succeed(value)
  }

  return decodeFailureEffect({
    actual: value,
    expectation: "JSON object",
    label,
  })
}

export function readRecordFieldEffect(
  record: JsonRecord,
  field: string,
  label: string
): Effect.Effect<JsonRecord, JourneyDecodeError> {
  return decodeRecordEffect(record[field], `${label}.${field}`)
}

export function readStringFieldEffect(
  record: JsonRecord,
  field: string,
  label: string
): Effect.Effect<string, JourneyDecodeError> {
  const value = record[field]

  if (typeof value === "string" && value.length > 0) {
    return Effect.succeed(value)
  }

  return decodeFailureEffect({
    actual: value,
    expectation: "non-empty string",
    field,
    label,
  })
}

export function readNullableStringFieldEffect(
  record: JsonRecord,
  field: string,
  label: string
): Effect.Effect<string | null, JourneyDecodeError> {
  const value = record[field]

  if (value === null) {
    return Effect.succeed(null)
  }

  if (typeof value === "string" && value.length > 0) {
    return Effect.succeed(value)
  }

  return decodeFailureEffect({
    actual: value,
    expectation: "null or a non-empty string",
    field,
    label,
  })
}

export function readNumberFieldEffect(
  record: JsonRecord,
  field: string,
  label: string
): Effect.Effect<number, JourneyDecodeError> {
  const value = record[field]

  if (typeof value === "number" && Number.isFinite(value)) {
    return Effect.succeed(value)
  }

  return decodeFailureEffect({
    actual: value,
    expectation: "finite number",
    field,
    label,
  })
}

export function readStringArrayFieldEffect(
  record: JsonRecord,
  field: string,
  label: string
): Effect.Effect<string[], JourneyDecodeError> {
  const value = record[field]

  if (!Array.isArray(value)) {
    return decodeFailureEffect({
      actual: value,
      expectation: "array of strings",
      field,
      label,
    })
  }

  const strings: string[] = []

  for (const item of value) {
    if (typeof item !== "string") {
      return decodeFailureEffect({
        actual: item,
        expectation: "string array item",
        field,
        label,
      })
    }

    strings.push(item)
  }

  return Effect.succeed(strings)
}

export function readRecordArrayFieldEffect(
  record: JsonRecord,
  field: string,
  label: string
): Effect.Effect<JsonRecord[], JourneyDecodeError> {
  const value = record[field]

  if (!Array.isArray(value)) {
    return decodeFailureEffect({
      actual: value,
      expectation: "array of JSON objects",
      field,
      label,
    })
  }

  const records: JsonRecord[] = []

  for (const item of value) {
    if (!isJsonRecord(item)) {
      return decodeFailureEffect({
        actual: item,
        expectation: "JSON object array item",
        field,
        label,
      })
    }

    records.push(item)
  }

  return Effect.succeed(records)
}

function decodeFailureEffect<A>(input: DecodeFailureInput): Effect.Effect<A, JourneyDecodeError> {
  return Effect.fail(
    new JourneyDecodeError({
      cause: {
        actual: input.actual,
        expectation: input.expectation,
      },
      field: input.field ?? null,
      label: input.label,
    })
  )
}

function isJsonRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
