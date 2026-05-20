import { Data } from "effect"
import { ZodError } from "zod"

export type WorkflowValidationIssue = {
  readonly message: string
  readonly path: Array<number | string>
}

export class WorkflowInputInvalidError extends Data.TaggedError("WorkflowInputInvalidError")<{
  readonly cause: unknown
  readonly issues: WorkflowValidationIssue[]
  readonly message: string
  readonly workflow: string
}> {}

export class WorkflowResultInvalidError extends Data.TaggedError("WorkflowResultInvalidError")<{
  readonly cause: unknown
  readonly issues: WorkflowValidationIssue[]
  readonly message: string
  readonly workflow: string
}> {}

export class WorkflowStartError extends Data.TaggedError("WorkflowStartError")<{
  readonly cause: unknown
  readonly message: string
  readonly workflow: string
}> {}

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
