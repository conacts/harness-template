import { Schema } from "effect"

import type { ExportsServiceError } from "@repo/exports"

export class ExportsOrganizationForbiddenError extends Schema.TaggedErrorClass<ExportsOrganizationForbiddenError>()(
  "ExportsOrganizationForbiddenError",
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
        "Exports routes require an organization-scoped API key for the requested organization.",
    })
  }
}

export type ExportsApiServiceError = ExportsOrganizationForbiddenError | ExportsServiceError
