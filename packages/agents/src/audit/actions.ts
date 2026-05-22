export const agentAuditActions = {
  approvalRequested: "agent.approval.requested",
  approvalResolved: "agent.approval.resolved",
  artifactRecorded: "agent.artifact.recorded",
  profileCreated: "agent.profile.created",
  runCanceled: "agent.run.canceled",
  runCompleted: "agent.run.completed",
  runFailed: "agent.run.failed",
  runStarted: "agent.run.started",
  runStepRecorded: "agent.run.step.recorded",
  toolInvoked: "agent.tool.invoked",
} as const satisfies Record<
  | "approvalRequested"
  | "approvalResolved"
  | "artifactRecorded"
  | "profileCreated"
  | "runCanceled"
  | "runCompleted"
  | "runFailed"
  | "runStarted"
  | "runStepRecorded"
  | "toolInvoked",
  string
>

export type AgentAuditAction = (typeof agentAuditActions)[keyof typeof agentAuditActions]
