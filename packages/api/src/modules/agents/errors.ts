import { Schema } from "effect"

import type { AgentsServiceError } from "@repo/agents"

export class AgentsOrganizationRequiredError extends Schema.TaggedErrorClass<AgentsOrganizationRequiredError>()(
  "AgentsOrganizationRequiredError",
  {
    message: Schema.String,
  }
) {
  constructor() {
    super({
      message: "Agent routes require an organization-scoped API key.",
    })
  }
}

export type AgentsApiServiceError = AgentsOrganizationRequiredError | AgentsServiceError
