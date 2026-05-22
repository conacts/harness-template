import { Schema } from "effect"

export type JourneyHttpErrorDetails = {
  readonly body: string
  readonly method: string
  readonly requestId: string | null
  readonly status: number
  readonly url: string
}

const JourneyHttpErrorDetailsSchema = Schema.Struct({
  body: Schema.String,
  method: Schema.String,
  requestId: Schema.NullOr(Schema.String),
  status: Schema.Number,
  url: Schema.String,
})

export class JourneyHttpError extends Schema.TaggedErrorClass<JourneyHttpError>()(
  "JourneyHttpError",
  {
    body: Schema.String,
    details: JourneyHttpErrorDetailsSchema,
    message: Schema.String,
    method: Schema.String,
    requestId: Schema.NullOr(Schema.String),
    status: Schema.Number,
    url: Schema.String,
  }
) {
  constructor(args: {
    readonly body: string
    readonly message?: string
    readonly method: string
    readonly requestId?: string | null
    readonly status: number
    readonly url: string
  }) {
    const requestId = args.requestId ?? null
    const details = {
      body: args.body,
      method: args.method,
      requestId,
      status: args.status,
      url: args.url,
    }

    super({
      ...details,
      details,
      message: args.message ?? buildJourneyHttpErrorMessage(details),
    })
  }
}

export class JourneyDecodeError extends Schema.TaggedErrorClass<JourneyDecodeError>()(
  "JourneyDecodeError",
  {
    cause: Schema.Unknown,
    field: Schema.NullOr(Schema.String),
    label: Schema.String,
    message: Schema.String,
  }
) {
  constructor(args: {
    readonly cause: unknown
    readonly field?: string | null
    readonly label: string
  }) {
    super({
      cause: args.cause,
      field: args.field ?? null,
      label: args.label,
      message: `Failed to decode journey response for ${args.label}.`,
    })
  }
}

export class JourneyAssertionError extends Schema.TaggedErrorClass<JourneyAssertionError>()(
  "JourneyAssertionError",
  {
    actual: Schema.Unknown,
    expectation: Schema.String,
    label: Schema.String,
    message: Schema.String,
  }
) {
  constructor(args: {
    readonly actual: unknown
    readonly expectation: string
    readonly label: string
  }) {
    super({
      ...args,
      message: `Journey assertion failed for ${args.label}: ${args.expectation}.`,
    })
  }
}

export class JourneySetupError extends Schema.TaggedErrorClass<JourneySetupError>()(
  "JourneySetupError",
  {
    cause: Schema.Unknown,
    message: Schema.String,
    operation: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly operation: string }) {
    super({
      ...args,
      message: `Journey setup failed during ${args.operation}.`,
    })
  }
}

export class JourneyCleanupError extends Schema.TaggedErrorClass<JourneyCleanupError>()(
  "JourneyCleanupError",
  {
    cause: Schema.Unknown,
    message: Schema.String,
    operation: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly operation: string }) {
    super({
      ...args,
      message: `Journey cleanup failed during ${args.operation}.`,
    })
  }
}

export type JourneyError =
  | JourneyAssertionError
  | JourneyCleanupError
  | JourneyDecodeError
  | JourneyHttpError
  | JourneySetupError

export function isJourneyError(error: unknown): error is JourneyError {
  return (
    error instanceof JourneyAssertionError ||
    error instanceof JourneyCleanupError ||
    error instanceof JourneyDecodeError ||
    error instanceof JourneyHttpError ||
    error instanceof JourneySetupError
  )
}

function buildJourneyHttpErrorMessage(details: JourneyHttpErrorDetails): string {
  const bodySummary = details.body ? ` Body: ${details.body}` : ""

  return `${details.method} ${details.url} failed with ${details.status}.${bodySummary}`
}
