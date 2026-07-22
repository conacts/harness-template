import { Effect } from "effect"

import type { AgentsServiceDependencies } from "./dependencies.js"
import type { AgentResourceLinkTargetInput, AgentsService } from "./types.js"
import { assertNonEmptyStringEffect } from "./scope.js"

export function createAgentResourceLinkOperations(
  dependencies: AgentsServiceDependencies
): Pick<AgentsService, "getAgentResourceLinkTargetEffect"> {
  const getAgentResourceLinkTargetEffect = Effect.fn("agents.service.getResourceLinkTarget")(
    function* (input: AgentResourceLinkTargetInput) {
      yield* assertNonEmptyStringEffect(input.organizationId, "organizationId")
      yield* assertNonEmptyStringEffect(input.resourceId, "resourceId")

      const repository = yield* dependencies.resolveRepositoryEffect()
      const record =
        input.resourceType === "agent_run"
          ? yield* repository.findAgentRunByIdEffect({
              agentRunId: input.resourceId,
              organizationId: input.organizationId,
            })
          : yield* repository.findAgentArtifactByIdEffect({
              agentArtifactId: input.resourceId,
              organizationId: input.organizationId,
            })

      return record
        ? {
            id: record.id,
            organizationId: record.organizationId,
            workspaceId: record.workspaceId,
          }
        : null
    }
  )

  return { getAgentResourceLinkTargetEffect }
}
