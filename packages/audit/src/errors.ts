import { Schema } from "effect"

export class AuditInputError extends Schema.TaggedErrorClass<AuditInputError>()("AuditInputError", {
  field: Schema.String,
  message: Schema.String,
}) {}

export class AuditMetadataError extends Schema.TaggedErrorClass<AuditMetadataError>()(
  "AuditMetadataError",
  {
    message: Schema.String,
    path: Schema.String,
  }
) {
  constructor(args: { readonly message: string; readonly path: string }) {
    super(args)
  }
}

export class AuditRepositoryError extends Schema.TaggedErrorClass<AuditRepositoryError>()(
  "AuditRepositoryError",
  {
    cause: Schema.Defect,
    message: Schema.String,
    operation: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly operation: string }) {
    super({
      ...args,
      message: `Audit repository operation failed: ${args.operation}.`,
    })
  }
}

export type AuditServiceError = AuditInputError | AuditMetadataError | AuditRepositoryError
