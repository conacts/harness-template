import type { AgentResourceLinkTarget, AgentsService, AgentsServiceEffect } from "./types.js"

export type AgentRunTargetReaderInput = {
  readonly agentRunId: string
  readonly organizationId: string
}

export type AgentRunTargetReader = {
  readonly getAgentRunTargetEffect: (
    input: AgentRunTargetReaderInput
  ) => AgentsServiceEffect<AgentResourceLinkTarget | null>
}

export type AgentRunTargetSource = Pick<AgentsService, "getAgentResourceLinkTargetEffect">

/**
 * Adapts the Agents-owned resource-link reader to the narrow run-target port
 * used by consumers such as Chat, without coupling Agents to those consumers.
 */
export function createAgentRunTargetReader(source: AgentRunTargetSource): AgentRunTargetReader {
  return {
    getAgentRunTargetEffect: (input) =>
      source.getAgentResourceLinkTargetEffect({
        organizationId: input.organizationId,
        resourceId: input.agentRunId,
        resourceType: "agent_run",
      }),
  }
}
