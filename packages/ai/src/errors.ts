import { Schema } from "effect"

import type { AccessError } from "@repo/access"

export class AiAuditRecordError extends Schema.TaggedErrorClass<AiAuditRecordError>()(
  "AiAuditRecordError",
  {
    cause: Schema.Defect,
    message: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown }) {
    super({
      ...args,
      message: "AI audit event recording failed.",
    })
  }
}

export class AiConfigurationError extends Schema.TaggedErrorClass<AiConfigurationError>()(
  "AiConfigurationError",
  {
    message: Schema.String,
    reason: Schema.String,
  }
) {
  constructor(args: { readonly reason: string }) {
    super({
      ...args,
      message: `Invalid AI configuration: ${args.reason}.`,
    })
  }
}

export class AiGenerationNotFoundError extends Schema.TaggedErrorClass<AiGenerationNotFoundError>()(
  "AiGenerationNotFoundError",
  {
    generationId: Schema.String,
    message: Schema.String,
  }
) {
  constructor(args: { readonly generationId: string }) {
    super({
      ...args,
      message: `AI generation ${args.generationId} was not found.`,
    })
  }
}

export class AiInputError extends Schema.TaggedErrorClass<AiInputError>()("AiInputError", {
  field: Schema.String,
  message: Schema.String,
}) {}

export class AiOutputValidationError extends Schema.TaggedErrorClass<AiOutputValidationError>()(
  "AiOutputValidationError",
  {
    generationId: Schema.String,
    message: Schema.String,
    reason: Schema.String,
  }
) {
  constructor(args: { readonly generationId: string; readonly reason: string }) {
    super({
      ...args,
      message: `AI output validation failed for generation ${args.generationId}.`,
    })
  }
}

export class AiProviderError extends Schema.TaggedErrorClass<AiProviderError>()("AiProviderError", {
  cause: Schema.Defect,
  message: Schema.String,
  operation: Schema.String,
  provider: Schema.String,
}) {
  constructor(args: {
    readonly cause: unknown
    readonly operation: string
    readonly provider: string
  }) {
    super({
      ...args,
      message: `AI provider operation failed: ${args.provider}.${args.operation}.`,
    })
  }
}

export class AiRepositoryError extends Schema.TaggedErrorClass<AiRepositoryError>()(
  "AiRepositoryError",
  {
    cause: Schema.Defect,
    message: Schema.String,
    operation: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly operation: string }) {
    super({
      ...args,
      message: `AI repository operation failed: ${args.operation}.`,
    })
  }
}

export type AiServiceError =
  | AccessError
  | AiAuditRecordError
  | AiConfigurationError
  | AiGenerationNotFoundError
  | AiInputError
  | AiOutputValidationError
  | AiProviderError
  | AiRepositoryError
