import { Schema } from "effect"

import type { AccessActorType, AccessDeniedDecision, AccessDenialReasonCode } from "./vocabulary.js"

export class AccessInputError extends Schema.TaggedErrorClass<AccessInputError>()(
  "AccessInputError",
  {
    field: Schema.String,
    message: Schema.String,
  }
) {}

export class AccessReaderError extends Schema.TaggedErrorClass<AccessReaderError>()(
  "AccessReaderError",
  {
    cause: Schema.Unknown,
    message: Schema.String,
    operation: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly operation: string }) {
    super({
      ...args,
      message: `Access reader operation failed: ${args.operation}.`,
    })
  }
}

export type AccessDeniedErrorInput = {
  readonly actionId?: string | null
  readonly actorType: AccessActorType
  readonly organizationId: string
  readonly reasonCode: AccessDenialReasonCode
  readonly resourceId?: string | null
  readonly resourceType?: string | null
  readonly safeSummary: string
  readonly workspaceId?: string | null
}

export class AccessDeniedError extends Schema.TaggedErrorClass<AccessDeniedError>()(
  "AccessDeniedError",
  {
    actionId: Schema.NullOr(Schema.String),
    actorType: Schema.String,
    message: Schema.String,
    organizationId: Schema.String,
    reasonCode: Schema.String,
    resourceId: Schema.NullOr(Schema.String),
    resourceType: Schema.NullOr(Schema.String),
    safeSummary: Schema.String,
    workspaceId: Schema.NullOr(Schema.String),
  }
) {
  constructor(args: AccessDeniedErrorInput | { readonly decision: AccessDeniedDecision }) {
    const input = "decision" in args ? args.decision : args

    super({
      actionId: input.actionId ?? null,
      actorType: input.actorType,
      message: input.safeSummary,
      organizationId: input.organizationId,
      reasonCode: input.reasonCode,
      resourceId: input.resourceId ?? null,
      resourceType: input.resourceType ?? null,
      safeSummary: input.safeSummary,
      workspaceId: input.workspaceId ?? null,
    })
  }
}

export type AccessError = AccessDeniedError | AccessInputError | AccessReaderError
