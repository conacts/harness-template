import { Schema } from "effect"

import type { EvidenceServiceError } from "@repo/evidence"

export class EvidenceOrganizationForbiddenError extends Schema.TaggedErrorClass<EvidenceOrganizationForbiddenError>()(
  "EvidenceOrganizationForbiddenError",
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
        "Evidence routes require an organization-scoped API key for the requested organization.",
    })
  }
}

export type EvidenceApiServiceError = EvidenceOrganizationForbiddenError | EvidenceServiceError
