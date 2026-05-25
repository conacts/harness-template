import { Schema } from "effect"

import type { AccessError } from "@repo/access"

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

export class EvidenceCitationConflictError extends Schema.TaggedErrorClass<EvidenceCitationConflictError>()(
  "EvidenceCitationConflictError",
  {
    documentChunkId: Schema.String,
    documentSourceSpanId: Schema.NullOr(Schema.String),
    evidenceClaimId: Schema.String,
    message: Schema.String,
    relation: Schema.String,
  }
) {
  constructor(args: {
    readonly documentChunkId: string
    readonly documentSourceSpanId: string | null
    readonly evidenceClaimId: string
    readonly relation: string
  }) {
    super({
      ...args,
      message: "Evidence citation already exists for this claim, source, and relation.",
    })
  }
}

export class EvidenceClaimUnchangedError extends Schema.TaggedErrorClass<EvidenceClaimUnchangedError>()(
  "EvidenceClaimUnchangedError",
  {
    evidenceClaimId: Schema.String,
    message: Schema.String,
  }
) {
  constructor(args: { readonly evidenceClaimId: string }) {
    super({
      ...args,
      message: "Evidence claim support update did not change status or confidence score.",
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
  | AccessError
  | EvidenceAuditRecordError
  | EvidenceClaimUnchangedError
  | EvidenceCitationConflictError
  | EvidenceInputError
  | EvidenceNotFoundError
  | EvidenceRepositoryError
