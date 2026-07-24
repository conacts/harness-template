import { Schema } from "effect"

export class ActionDefinitionError extends Schema.TaggedErrorClass<ActionDefinitionError>()(
  "ActionDefinitionError",
  {
    actionId: Schema.NullOr(Schema.String),
    message: Schema.String,
    reason: Schema.String,
  }
) {
  constructor(args: { readonly actionId?: string | null; readonly reason: string }) {
    super({
      actionId: args.actionId ?? null,
      message: `Invalid action definition: ${args.reason}.`,
      reason: args.reason,
    })
  }
}

export class ActionRegistryError extends Schema.TaggedErrorClass<ActionRegistryError>()(
  "ActionRegistryError",
  {
    cause: Schema.Unknown,
    message: Schema.String,
    operation: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly operation: string }) {
    super({
      ...args,
      message: `Action registry operation failed: ${args.operation}.`,
    })
  }
}

export class ActionCoverageError extends Schema.TaggedErrorClass<ActionCoverageError>()(
  "ActionCoverageError",
  {
    actionId: Schema.String,
    message: Schema.String,
    reason: Schema.String,
    reference: Schema.String,
    referenceType: Schema.String,
  }
) {
  constructor(args: {
    readonly actionId: string
    readonly reason: string
    readonly reference: string
    readonly referenceType: string
  }) {
    super({
      ...args,
      message: `Action coverage check failed for ${args.actionId}: ${args.reason} (${args.referenceType}: ${args.reference}).`,
    })
  }
}

export class ActionAuditProofError extends Schema.TaggedErrorClass<ActionAuditProofError>()(
  "ActionAuditProofError",
  {
    actionId: Schema.String,
    auditAction: Schema.String,
    filePath: Schema.String,
    message: Schema.String,
    reason: Schema.String,
  }
) {
  constructor(args: {
    readonly actionId: string
    readonly auditAction: string
    readonly filePath: string
    readonly reason: string
  }) {
    super({
      ...args,
      message: `Action audit proof failed for ${args.actionId} (${args.auditAction}): ${args.reason} (${args.filePath}).`,
    })
  }
}

export class ActionRequiredCoverageError extends Schema.TaggedErrorClass<ActionRequiredCoverageError>()(
  "ActionRequiredCoverageError",
  {
    message: Schema.String,
    owner: Schema.String,
    reason: Schema.String,
    reference: Schema.String,
    referenceType: Schema.String,
  }
) {
  constructor(args: {
    readonly owner: string
    readonly reason: string
    readonly reference: string
    readonly referenceType: string
  }) {
    super({
      ...args,
      message: `Required action coverage check failed for ${args.owner}: ${args.reason} (${args.referenceType}: ${args.reference}).`,
    })
  }
}

export class ActionNotFoundError extends Schema.TaggedErrorClass<ActionNotFoundError>()(
  "ActionNotFoundError",
  {
    actionId: Schema.String,
    message: Schema.String,
  }
) {
  constructor(args: { readonly actionId: string }) {
    super({
      ...args,
      message: `Action ${args.actionId} was not found.`,
    })
  }
}

export type ActionsError =
  | ActionAuditProofError
  | ActionCoverageError
  | ActionDefinitionError
  | ActionNotFoundError
  | ActionRequiredCoverageError
  | ActionRegistryError
