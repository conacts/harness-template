import { Schema } from "effect"

const utcIsoDateTimePattern = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?Z$/

export const workflowIsoDateTimeStringSchema = Schema.String.check(
  Schema.makeFilter((value) =>
    isUtcIsoDateTimeString(value)
      ? undefined
      : "Expected a UTC ISO datetime string, for example 2026-05-20T00:00:00.000Z."
  )
)

export const workflowRunIdSchema = Schema.NonEmptyString

export type WorkflowIsoDateTimeString = Schema.Schema.Type<typeof workflowIsoDateTimeStringSchema>

export type WorkflowRunId = Schema.Schema.Type<typeof workflowRunIdSchema>

export function parseWorkflowSchema<T>(schema: Schema.Decoder<T>, input: unknown): T {
  return Schema.decodeUnknownSync(schema)(input)
}

export function isUtcIsoDateTimeString(value: string): boolean {
  const match = utcIsoDateTimePattern.exec(value)

  if (!match) {
    return false
  }

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const hour = Number(match[4])
  const minute = Number(match[5])
  const second = Number(match[6])
  const timestamp = Date.parse(value)

  if (!Number.isFinite(timestamp)) {
    return false
  }

  const date = new Date(timestamp)

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() + 1 === month &&
    date.getUTCDate() === day &&
    date.getUTCHours() === hour &&
    date.getUTCMinutes() === minute &&
    date.getUTCSeconds() === second
  )
}
