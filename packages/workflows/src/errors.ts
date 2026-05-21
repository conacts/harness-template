import { Schema } from "effect"
import { ZodError } from "zod"

export type WorkflowFailureKind = "fatal" | "retryable"

export type WorkflowValidationIssue = {
  readonly message: string
  readonly path: Array<number | string>
}

const WorkflowValidationIssueSchema = Schema.Struct({
  message: Schema.String,
  path: Schema.Array(Schema.Union([Schema.Number, Schema.String])),
})

export class WorkflowInputInvalidError extends Schema.TaggedErrorClass<WorkflowInputInvalidError>()(
  "WorkflowInputInvalidError",
  {
    cause: Schema.Defect,
    issues: Schema.Array(WorkflowValidationIssueSchema),
    message: Schema.String,
    workflow: Schema.String,
  }
) {
  constructor(args: {
    readonly cause: unknown
    readonly issues: WorkflowValidationIssue[]
    readonly message: string
    readonly workflow: string
  }) {
    super(args)
  }
}

export class WorkflowResultInvalidError extends Schema.TaggedErrorClass<WorkflowResultInvalidError>()(
  "WorkflowResultInvalidError",
  {
    cause: Schema.Defect,
    issues: Schema.Array(WorkflowValidationIssueSchema),
    message: Schema.String,
    workflow: Schema.String,
  }
) {
  constructor(args: {
    readonly cause: unknown
    readonly issues: WorkflowValidationIssue[]
    readonly message: string
    readonly workflow: string
  }) {
    super(args)
  }
}

export class WorkflowStartError extends Schema.TaggedErrorClass<WorkflowStartError>()(
  "WorkflowStartError",
  {
    cause: Schema.Defect,
    failureKind: Schema.Literals(["fatal", "retryable"]),
    message: Schema.String,
    workflow: Schema.String,
  }
) {
  constructor(args: {
    readonly cause: unknown
    readonly failureKind?: WorkflowFailureKind
    readonly message: string
    readonly workflow: string
  }) {
    super({
      ...args,
      failureKind: args.failureKind ?? classifyWorkflowStartFailureKind(args.cause),
    })
  }
}

export type WorkflowError =
  | WorkflowInputInvalidError
  | WorkflowResultInvalidError
  | WorkflowStartError

export function createWorkflowValidationIssues(cause: unknown): WorkflowValidationIssue[] {
  if (cause instanceof ZodError) {
    return cause.issues.map((issue) => ({
      message: issue.message,
      path: issue.path.map((path) => (typeof path === "symbol" ? path.toString() : path)),
    }))
  }

  return [
    {
      message: cause instanceof Error ? cause.message : String(cause),
      path: [],
    },
  ]
}

export function classifyWorkflowStartFailureKind(cause: unknown): WorkflowFailureKind {
  const code = readErrorProperty(cause, "code")
  const status = readErrorProperty(cause, "status") ?? readErrorProperty(cause, "statusCode")

  if (
    code === "ECONNRESET" ||
    code === "ECONNREFUSED" ||
    code === "ETIMEDOUT" ||
    code === "EHOSTUNREACH" ||
    code === "ENOTFOUND"
  ) {
    return "retryable"
  }

  if (typeof status === "number" && (status === 429 || status >= 500)) {
    return "retryable"
  }

  return "fatal"
}

function readErrorProperty(error: unknown, property: string): unknown {
  return typeof error === "object" && error !== null
    ? Object.getOwnPropertyDescriptor(error, property)?.value
    : undefined
}
