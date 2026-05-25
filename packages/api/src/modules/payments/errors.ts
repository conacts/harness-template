import { Schema } from "effect"

import type { AccessError } from "@repo/access"
import type { PaymentsServiceError } from "@repo/payments"

export class PaymentsOrganizationForbiddenError extends Schema.TaggedErrorClass<PaymentsOrganizationForbiddenError>()(
  "PaymentsOrganizationForbiddenError",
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
        "Payments routes require an organization-scoped API key for the requested organization.",
    })
  }
}

export type PaymentsApiServiceError =
  | AccessError
  | PaymentsOrganizationForbiddenError
  | PaymentsServiceError
