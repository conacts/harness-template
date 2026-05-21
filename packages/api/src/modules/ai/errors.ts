import { Schema } from "effect"

import type { AiServiceError } from "@repo/ai"

export class AiOrganizationForbiddenError extends Schema.TaggedErrorClass<AiOrganizationForbiddenError>()(
  "AiOrganizationForbiddenError",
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
      message: "AI routes require an organization-scoped API key for the requested organization.",
    })
  }
}

export type AiApiServiceError = AiOrganizationForbiddenError | AiServiceError
