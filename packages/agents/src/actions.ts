import { defineAction, type ActionDefinition } from "@repo/actions"

import { agentWorkflowSurfaceIds } from "./action-surfaces.js"
import { agentAuditActions } from "./audit/actions.js"

export const agentActionManifest = [
  defineAction({
    auditExpectations: [{ action: agentAuditActions.profileCreated, outcomes: ["success"] }],
    id: "agents.profile.create",
    kind: "mutation",
    owner: "@repo/agents",
    requiredPermissions: [{ permissions: ["create"], resource: "agent_profile" }],
    surfaces: [
      { operationId: "createAgentProfile", type: "api" },
      { command: "agents create-profile", type: "cli" },
    ],
  }),
  defineAction({
    auditExpectations: [{ action: agentAuditActions.runStarted, outcomes: ["success"] }],
    id: "agents.run.start",
    kind: "mutation",
    owner: "@repo/agents",
    requiredPermissions: [{ permissions: ["create"], resource: "agent_run" }],
    surfaces: [
      { operationId: "startAgentRun", type: "api" },
      { command: "agents start-run", type: "cli" },
      { type: "workflow", workflowId: agentWorkflowSurfaceIds.run },
    ],
  }),
  defineAction({
    id: "agents.runs.list",
    kind: "query",
    owner: "@repo/agents",
    requiredPermissions: [{ permissions: ["read"], resource: "agent_run" }],
    surfaces: [
      { operationId: "listAgentRuns", type: "api" },
      { command: "agents list-runs", type: "cli" },
    ],
  }),
  defineAction({
    id: "agents.run.get",
    kind: "query",
    owner: "@repo/agents",
    requiredPermissions: [{ permissions: ["read"], resource: "agent_run" }],
    surfaces: [
      { operationId: "getAgentRun", type: "api" },
      { command: "agents get-run", type: "cli" },
    ],
  }),
  defineAction({
    auditExpectations: [{ action: agentAuditActions.runStepRecorded, outcomes: ["success"] }],
    id: "agents.run.step.record",
    kind: "mutation",
    owner: "@repo/agents",
    requiredPermissions: [{ permissions: ["update"], resource: "agent_run" }],
    surfaces: [
      { operationId: "recordAgentStep", type: "api" },
      { command: "agents record-step", type: "cli" },
    ],
  }),
  defineAction({
    auditExpectations: [
      { action: agentAuditActions.toolInvoked, outcomes: ["success", "failure"] },
    ],
    id: "agents.tool.invoke",
    kind: "mutation",
    owner: "@repo/agents",
    requiredPermissions: [{ permissions: ["invoke"], resource: "agent_tool" }],
    surfaces: [
      { operationId: "recordAgentToolInvocation", type: "api" },
      { command: "agents record-tool-invocation", type: "cli" },
      { type: "workflow", workflowId: agentWorkflowSurfaceIds.toolInvocation },
    ],
  }),
  defineAction({
    auditExpectations: [{ action: agentAuditActions.approvalRequested, outcomes: ["success"] }],
    id: "agents.approval.request",
    kind: "mutation",
    owner: "@repo/agents",
    requiredPermissions: [{ permissions: ["create"], resource: "agent_approval" }],
    surfaces: [
      { operationId: "requestAgentApproval", type: "api" },
      { command: "agents request-approval", type: "cli" },
      { type: "workflow", workflowId: agentWorkflowSurfaceIds.approval },
    ],
  }),
  defineAction({
    auditExpectations: [
      { action: agentAuditActions.toolInvoked, outcomes: ["success", "failure"] },
      { action: agentAuditActions.approvalRequested, outcomes: ["success"] },
    ],
    id: "agents.tool.approval.request",
    kind: "mutation",
    owner: "@repo/agents",
    requiredPermissions: [
      { permissions: ["invoke"], resource: "agent_tool" },
      { permissions: ["create"], resource: "agent_approval" },
    ],
    surfaces: [
      { operationId: "requestAgentToolApproval", type: "api" },
      { command: "agents request-tool-approval", type: "cli" },
    ],
  }),
  defineAction({
    auditExpectations: [
      { action: agentAuditActions.approvalResolved, outcomes: ["success", "denied"] },
    ],
    id: "agents.approval.resolve",
    kind: "mutation",
    owner: "@repo/agents",
    requiredPermissions: [{ permissions: ["update"], resource: "agent_approval" }],
    surfaces: [
      { operationId: "resolveAgentApproval", type: "api" },
      { command: "agents resolve-approval", type: "cli" },
    ],
  }),
  defineAction({
    auditExpectations: [{ action: agentAuditActions.artifactRecorded, outcomes: ["success"] }],
    id: "agents.artifact.record",
    kind: "mutation",
    owner: "@repo/agents",
    requiredPermissions: [{ permissions: ["create"], resource: "agent_artifact" }],
    surfaces: [
      { operationId: "recordAgentArtifact", type: "api" },
      { command: "agents record-artifact", type: "cli" },
      { type: "workflow", workflowId: agentWorkflowSurfaceIds.artifact },
    ],
  }),
  defineAction({
    auditExpectations: [{ action: agentAuditActions.runCompleted, outcomes: ["success"] }],
    id: "agents.run.complete",
    kind: "mutation",
    owner: "@repo/agents",
    requiredPermissions: [{ permissions: ["update"], resource: "agent_run" }],
    surfaces: [
      { operationId: "completeAgentRun", type: "api" },
      { command: "agents complete-run", type: "cli" },
      { type: "workflow", workflowId: agentWorkflowSurfaceIds.complete },
    ],
  }),
  defineAction({
    auditExpectations: [{ action: agentAuditActions.runFailed, outcomes: ["failure"] }],
    id: "agents.run.fail",
    kind: "mutation",
    owner: "@repo/agents",
    requiredPermissions: [{ permissions: ["update"], resource: "agent_run" }],
    surfaces: [
      { operationId: "failAgentRun", type: "api" },
      { command: "agents fail-run", type: "cli" },
      { type: "workflow", workflowId: agentWorkflowSurfaceIds.fail },
    ],
  }),
  defineAction({
    auditExpectations: [{ action: agentAuditActions.runCanceled, outcomes: ["skipped"] }],
    id: "agents.run.cancel",
    kind: "mutation",
    owner: "@repo/agents",
    requiredPermissions: [{ permissions: ["update"], resource: "agent_run" }],
    surfaces: [
      { operationId: "cancelAgentRun", type: "api" },
      { command: "agents cancel-run", type: "cli" },
    ],
  }),
] satisfies readonly ActionDefinition[]
