import { Schema } from "effect"

import type { AccessError } from "@repo/access"

export class ExportInputError extends Schema.TaggedErrorClass<ExportInputError>()(
  "ExportInputError",
  {
    field: Schema.String,
    message: Schema.String,
  }
) {
  constructor(args: { readonly field: string; readonly message: string }) {
    super(args)
  }
}

export class ExportNotFoundError extends Schema.TaggedErrorClass<ExportNotFoundError>()(
  "ExportNotFoundError",
  {
    exportArtifactId: Schema.String,
    message: Schema.String,
  }
) {
  constructor(args: { readonly exportArtifactId: string }) {
    super({
      ...args,
      message: `Export artifact ${args.exportArtifactId} was not found.`,
    })
  }
}

export class ExportSourceResourceNotFoundError extends Schema.TaggedErrorClass<ExportSourceResourceNotFoundError>()(
  "ExportSourceResourceNotFoundError",
  {
    message: Schema.String,
    resourceType: Schema.String,
  }
) {
  constructor(args: { readonly resourceType: string }) {
    super({
      ...args,
      message: `Export source resource ${args.resourceType} was not found.`,
    })
  }
}

export class ExportSourceResourceValidationError extends Schema.TaggedErrorClass<ExportSourceResourceValidationError>()(
  "ExportSourceResourceValidationError",
  {
    cause: Schema.Unknown,
    message: Schema.String,
    operation: Schema.String,
    resourceType: Schema.String,
  }
) {
  constructor(args: {
    readonly cause: unknown
    readonly operation: string
    readonly resourceType: string
  }) {
    super({
      ...args,
      message: `Export source resource validation failed for ${args.resourceType}.`,
    })
  }
}

export class ExportInvalidStateError extends Schema.TaggedErrorClass<ExportInvalidStateError>()(
  "ExportInvalidStateError",
  {
    exportArtifactId: Schema.String,
    message: Schema.String,
    status: Schema.String,
    transition: Schema.String,
  }
) {
  constructor(args: {
    readonly exportArtifactId: string
    readonly status: string
    readonly transition: string
  }) {
    super({
      ...args,
      message: `Export artifact ${args.exportArtifactId} cannot transition through ${args.transition} from ${args.status}.`,
    })
  }
}

export class ExportRepositoryError extends Schema.TaggedErrorClass<ExportRepositoryError>()(
  "ExportRepositoryError",
  {
    cause: Schema.Unknown,
    message: Schema.String,
    operation: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown; readonly operation: string }) {
    super({
      ...args,
      message: `Exports repository operation failed: ${args.operation}.`,
    })
  }
}

export class ExportAuditRecordError extends Schema.TaggedErrorClass<ExportAuditRecordError>()(
  "ExportAuditRecordError",
  {
    cause: Schema.Unknown,
    message: Schema.String,
  }
) {
  constructor(args: { readonly cause: unknown }) {
    super({
      ...args,
      message: "Exports audit record failed.",
    })
  }
}

export class ExportRenderError extends Schema.TaggedErrorClass<ExportRenderError>()(
  "ExportRenderError",
  {
    format: Schema.String,
    message: Schema.String,
    path: Schema.String,
  }
) {
  constructor(args: { readonly format: string; readonly message: string; readonly path?: string }) {
    super({
      ...args,
      path: args.path ?? "$",
    })
  }
}

export class ExportStorageError extends Schema.TaggedErrorClass<ExportStorageError>()(
  "ExportStorageError",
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
      message: `Exports storage operation failed: ${args.operation}.`,
      storageObjectId: args.storageObjectId ?? null,
    })
  }
}

export type ExportsServiceError =
  | AccessError
  | ExportAuditRecordError
  | ExportInvalidStateError
  | ExportInputError
  | ExportNotFoundError
  | ExportRepositoryError
  | ExportRenderError
  | ExportStorageError
  | ExportSourceResourceNotFoundError
  | ExportSourceResourceValidationError
