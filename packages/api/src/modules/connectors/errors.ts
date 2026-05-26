import { Schema } from "effect"

import type { ConnectorsServiceError } from "@repo/connectors"

export class ConnectorsOrganizationForbiddenError extends Schema.TaggedErrorClass<ConnectorsOrganizationForbiddenError>()(
  "ConnectorsOrganizationForbiddenError",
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
        "Connector routes require an organization-scoped API key for the requested organization.",
    })
  }
}

export type ConnectorsApiServiceError =
  | ConnectorsOrganizationForbiddenError
  | ConnectorsServiceError
