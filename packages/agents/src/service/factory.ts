import { createAgentApprovalOperations } from "./approvals.js"
import { createAgentArtifactOperations } from "./artifacts.js"
import { createAgentsServiceDependencies, createCheckHealthEffect } from "./dependencies.js"
import { createAgentProfileOperations } from "./profiles.js"
import { createAgentRunOperations } from "./runs.js"
import { createAgentStepOperations } from "./steps.js"
import { createAgentToolInvocationOperations } from "./tool-invocations.js"
import type { AgentsService, CreateAgentsServiceOptions } from "./types.js"

export function createAgentsService(options: CreateAgentsServiceOptions = {}): AgentsService {
  const dependencies = createAgentsServiceDependencies(options)
  const toolInvocationOperations = createAgentToolInvocationOperations(dependencies)

  return {
    ...createAgentApprovalOperations(dependencies, toolInvocationOperations),
    ...createAgentArtifactOperations(dependencies),
    ...createAgentProfileOperations(dependencies),
    ...createAgentRunOperations(dependencies),
    ...createAgentStepOperations(dependencies),
    ...toolInvocationOperations,
    checkHealthEffect: createCheckHealthEffect(dependencies),
  }
}
