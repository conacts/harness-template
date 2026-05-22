import { Schema } from "effect"

export class ToolDefinitionError extends Schema.TaggedErrorClass<ToolDefinitionError>()(
  "ToolDefinitionError",
  {
    toolId: Schema.NullOr(Schema.String),
    message: Schema.String,
    reason: Schema.String,
  }
) {
  constructor(args: { readonly toolId?: string | null; readonly reason: string }) {
    super({
      toolId: args.toolId ?? null,
      message: `Invalid tool definition: ${args.reason}.`,
      reason: args.reason,
    })
  }
}

export class ToolNotFoundError extends Schema.TaggedErrorClass<ToolNotFoundError>()(
  "ToolNotFoundError",
  {
    toolId: Schema.String,
    message: Schema.String,
  }
) {
  constructor(args: { readonly toolId: string }) {
    super({
      ...args,
      message: `Tool ${args.toolId} was not found.`,
    })
  }
}

export class ToolInputValidationError extends Schema.TaggedErrorClass<ToolInputValidationError>()(
  "ToolInputValidationError",
  {
    toolId: Schema.String,
    message: Schema.String,
    reason: Schema.String,
  }
) {
  constructor(args: { readonly toolId: string; readonly reason: string }) {
    super({
      ...args,
      message: `Tool ${args.toolId} input validation failed.`,
    })
  }
}

export class ToolOutputValidationError extends Schema.TaggedErrorClass<ToolOutputValidationError>()(
  "ToolOutputValidationError",
  {
    toolId: Schema.String,
    message: Schema.String,
    reason: Schema.String,
  }
) {
  constructor(args: { readonly toolId: string; readonly reason: string }) {
    super({
      ...args,
      message: `Tool ${args.toolId} output validation failed.`,
    })
  }
}

export class ToolExecutionError extends Schema.TaggedErrorClass<ToolExecutionError>()(
  "ToolExecutionError",
  {
    toolId: Schema.String,
    cause: Schema.Defect,
    message: Schema.String,
  }
) {
  constructor(args: { readonly toolId: string; readonly cause: unknown }) {
    super({
      ...args,
      message: `Tool ${args.toolId} execution failed.`,
    })
  }
}

export type ToolPrimitiveError = ToolInputValidationError | ToolOutputValidationError

export type ToolsServiceError =
  | ToolDefinitionError
  | ToolExecutionError
  | ToolNotFoundError
  | ToolPrimitiveError

export function isToolPrimitiveError(error: unknown): error is ToolPrimitiveError {
  return error instanceof ToolInputValidationError || error instanceof ToolOutputValidationError
}
