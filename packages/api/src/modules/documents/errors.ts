import { Schema } from "effect"

import type { DocumentsServiceError } from "@repo/documents"
import type { DocumentParserFailure } from "@repo/documents"

export class DocumentOrganizationForbiddenError extends Schema.TaggedErrorClass<DocumentOrganizationForbiddenError>()(
  "DocumentOrganizationForbiddenError",
  {
    actorOrganizationId: Schema.NullOr(Schema.String),
    message: Schema.String,
    organizationId: Schema.String,
  }
) {
  constructor(args: {
    readonly actorOrganizationId: string | null
    readonly organizationId: string
  }) {
    super({
      ...args,
      message:
        "Document routes require an organization-scoped API key for the requested organization.",
    })
  }
}

export class DocumentVersionContentMismatchError extends Schema.TaggedErrorClass<DocumentVersionContentMismatchError>()(
  "DocumentVersionContentMismatchError",
  {
    documentVersionId: Schema.String,
    message: Schema.String,
  }
) {
  constructor(args: { readonly documentVersionId: string }) {
    super({
      ...args,
      message: "Submitted text does not match the document version checksum.",
    })
  }
}

export class DocumentStorageOperationError extends Schema.TaggedErrorClass<DocumentStorageOperationError>()(
  "DocumentStorageOperationError",
  {
    cause: Schema.Defect,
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
      message: `Document storage operation failed: ${args.operation}.`,
      storageObjectId: args.storageObjectId ?? null,
    })
  }
}

export class DocumentStorageObjectNotFoundError extends Schema.TaggedErrorClass<DocumentStorageObjectNotFoundError>()(
  "DocumentStorageObjectNotFoundError",
  {
    message: Schema.String,
    storageObjectId: Schema.String,
  }
) {
  constructor(args: { readonly storageObjectId: string }) {
    super({
      ...args,
      message: `Storage object ${args.storageObjectId} was not found for the requested organization.`,
    })
  }
}

export type DocumentsApiServiceError =
  | DocumentOrganizationForbiddenError
  | DocumentStorageObjectNotFoundError
  | DocumentStorageOperationError
  | DocumentVersionContentMismatchError
  | DocumentParserFailure
  | DocumentsServiceError
