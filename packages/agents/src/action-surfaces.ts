export const agentWorkflowSurfaceIds = {
  approval: "agents.workflow_agent.approval",
  artifact: "agents.workflow_agent.artifact",
  complete: "agents.workflow_agent.complete",
  fail: "agents.workflow_agent.fail",
  run: "agents.workflow_agent.run",
  toolInvocation: "agents.workflow_agent.tool_invocation",
} as const

export const agentWorkflowSurfaceIdCatalog = [
  agentWorkflowSurfaceIds.approval,
  agentWorkflowSurfaceIds.artifact,
  agentWorkflowSurfaceIds.complete,
  agentWorkflowSurfaceIds.fail,
  agentWorkflowSurfaceIds.run,
  agentWorkflowSurfaceIds.toolInvocation,
] as const

export type AgentWorkflowSurfaceId = (typeof agentWorkflowSurfaceIdCatalog)[number]
