import type { AccessError } from "@repo/access"
import { Schema } from "effect"

export class ConnectorsAuditRecordError extends Schema.TaggedErrorClass<ConnectorsAuditRecordError>()(
  "ConnectorsAuditRecordError",
  {
    cause: Schema.Unknown,
    message: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown }) {
    super({
      ...args,
      message: "Connector audit record failed.",
    })
  }
}

export class ConnectorsConflictError extends Schema.TaggedErrorClass<ConnectorsConflictError>()(
  "ConnectorsConflictError",
  {
    conflictType: Schema.String,
    message: Schema.String,
    resourceType: Schema.String,
  }
) {
  constructor(args: { readonly conflictType: string; readonly resourceType: string }) {
    super({
      ...args,
      message: `Connector ${args.resourceType} already exists for ${args.conflictType}.`,
    })
  }
}

export class ConnectorsInputError extends Schema.TaggedErrorClass<ConnectorsInputError>()(
  "ConnectorsInputError",
  {
    field: Schema.String,
    message: Schema.String,
  }
) {
  constructor(args: { readonly field: string; readonly message: string }) {
    super(args)
  }
}

export class ConnectorsNotFoundError extends Schema.TaggedErrorClass<ConnectorsNotFoundError>()(
  "ConnectorsNotFoundError",
  {
    message: Schema.String,
    resourceId: Schema.String,
    resourceType: Schema.String,
  }
) {
  constructor(args: { readonly resourceId: string; readonly resourceType: string }) {
    super({
      ...args,
      message: `Connector ${args.resourceType} ${args.resourceId} was not found.`,
    })
  }
}

export class ConnectorsRepositoryError extends Schema.TaggedErrorClass<ConnectorsRepositoryError>()(
  "ConnectorsRepositoryError",
  {
    cause: Schema.Unknown,
    message: Schema.String,
    operation: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly operation: string }) {
    super({
      ...args,
      message: `Connectors repository operation failed: ${args.operation}.`,
    })
  }
}

export class ConnectorsProviderError extends Schema.TaggedErrorClass<ConnectorsProviderError>()(
  "ConnectorsProviderError",
  {
    code: Schema.String,
    message: Schema.String,
    operation: Schema.String,
    providerId: Schema.String,
    resourceId: Schema.NullOr(Schema.String),
    retryable: Schema.Boolean,
  }
) {
  constructor(args: {
    readonly code: string
    readonly message: string
    readonly operation: string
    readonly providerId: string
    readonly resourceId?: string | null
    readonly retryable?: boolean
  }) {
    super({
      ...args,
      resourceId: args.resourceId ?? null,
      retryable: args.retryable ?? false,
    })
  }
}

export class ConnectorsMaterializationError extends Schema.TaggedErrorClass<ConnectorsMaterializationError>()(
  "ConnectorsMaterializationError",
  {
    cause: Schema.Unknown,
    message: Schema.String,
    operation: Schema.String,
    storageObjectId: Schema.NullOr(Schema.String),
  }
) {
  constructor(args: {
    readonly cause: unknown
    readonly operation: string
    readonly storageObjectId?: string | null
  }) {
    super({
      ...args,
      message: `Connector materialization failed: ${args.operation}.`,
      storageObjectId: args.storageObjectId ?? null,
    })
  }
}

export class ConnectorsStateError extends Schema.TaggedErrorClass<ConnectorsStateError>()(
  "ConnectorsStateError",
  {
    message: Schema.String,
    resourceId: Schema.String,
    resourceType: Schema.String,
    state: Schema.String,
  }
) {
  constructor(args: {
    readonly message: string
    readonly resourceId: string
    readonly resourceType: string
    readonly state: string
  }) {
    super(args)
  }
}

export type ConnectorsServiceError =
  | AccessError
  | ConnectorsAuditRecordError
  | ConnectorsConflictError
  | ConnectorsInputError
  | ConnectorsMaterializationError
  | ConnectorsNotFoundError
  | ConnectorsProviderError
  | ConnectorsRepositoryError
  | ConnectorsStateError
