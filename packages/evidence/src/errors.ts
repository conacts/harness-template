import { Schema } from "effect"

export class EvidenceInputError extends Schema.TaggedErrorClass<EvidenceInputError>()(
  "EvidenceInputError",
  {
    field: Schema.String,
    message: Schema.String,
  }
) {}

export class EvidenceNotFoundError extends Schema.TaggedErrorClass<EvidenceNotFoundError>()(
  "EvidenceNotFoundError",
  {
    message: Schema.String,
    resourceId: Schema.String,
    resourceType: Schema.String,
  }
) {
  constructor(args: { readonly resourceId: string; readonly resourceType: string }) {
    super({
      ...args,
      message: `Evidence ${args.resourceType} ${args.resourceId} was not found.`,
    })
  }
}

export class EvidenceRepositoryError extends Schema.TaggedErrorClass<EvidenceRepositoryError>()(
  "EvidenceRepositoryError",
  {
    cause: Schema.Unknown,
    message: Schema.String,
    operation: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly operation: string }) {
    super({
      ...args,
      message: `Evidence repository operation failed: ${args.operation}.`,
    })
  }
}

export class EvidenceAuditRecordError extends Schema.TaggedErrorClass<EvidenceAuditRecordError>()(
  "EvidenceAuditRecordError",
  {
    cause: Schema.Unknown,
    message: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown }) {
    super({
      ...args,
      message: "Evidence audit record failed.",
    })
  }
}

export type EvidenceServiceError =
  | EvidenceAuditRecordError
  | EvidenceInputError
  | EvidenceNotFoundError
  | EvidenceRepositoryError
