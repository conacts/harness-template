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

export class AgentRuntimeDispatchError extends Schema.TaggedErrorClass<AgentRuntimeDispatchError>()(
  "AgentRuntimeDispatchError",
  {
    agentRunId: Schema.String,
    cause: Schema.Unknown,
    message: Schema.String,
    status: Schema.NullOr(Schema.Number),
  }
) {
  constructor(args: {
    readonly agentRunId: string
    readonly cause?: unknown
    readonly message?: string
    readonly status?: number | null
  }) {
    super({
      agentRunId: args.agentRunId,
      cause: args.cause,
      message: args.message ?? `Failed to dispatch agent run ${args.agentRunId}.`,
      status: args.status ?? null,
    })
  }
}

export type AgentsApiServiceError =
  | AgentRuntimeDispatchError
  | AgentsOrganizationRequiredError
  | AgentsServiceError
