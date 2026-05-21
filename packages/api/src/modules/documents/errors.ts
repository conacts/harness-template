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

export type DocumentsApiServiceError =
  | DocumentOrganizationForbiddenError
  | DocumentVersionContentMismatchError
  | DocumentParserFailure
  | DocumentsServiceError
