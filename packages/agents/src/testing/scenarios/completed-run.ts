import type { AccessPermissionGrant } from "@repo/access"
import { createAuditService, type AuditEventRecord, type AuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import {
  createRegisteredTool,
  createToolsService,
  defineTool,
  type ToolsService,
} from "@repo/tools"
import { Effect } from "effect"
import { z } from "zod"

import type { AgentOrganizationContext } from "../../agents.js"
import type {
  AgentApprovalRequestRecord,
  AgentArtifactRecord,
  AgentPermissionSnapshotRecord,
  AgentProfileRecord,
  AgentRunRecord,
  AgentRunStepRecord,
  AgentToolInvocationRecord,
} from "../../repository/index.js"
import { createAgentArtifactLinkValidator, createAgentsService } from "../../service/index.js"
import type { AgentsService } from "../../service/index.js"
import { createMemoryAgentsRepository, type MemoryAgentsRepository } from "../repository.js"
import type { AgentScenarioCleanupHint, AgentScenarioResourceReference } from "../types.js"
import { agentsTestDate } from "../types.js"

export type CreateCompletedAgentRunScenarioOptions = {
  readonly artifactLabel?: string
  readonly artifactResourceId?: string
  readonly artifactStorageObjectId?: string | null
  readonly actorUserId?: string
  readonly organizationId?: string
  readonly toolId?: string
  readonly toolName?: string
  readonly workspaceId?: string | null
}

export type CompletedAgentRunScenario = {
  readonly approval: AgentApprovalRequestRecord
  readonly artifact: AgentArtifactRecord
  readonly actorUserId: string
  readonly auditEvents: readonly AuditEventRecord[]
  readonly auditService: AuditService
  readonly cleanupHints: readonly AgentScenarioCleanupHint[]
  readonly completedRun: AgentRunRecord
  readonly context: AgentOrganizationContext
  readonly organizationId: string
  readonly permissionSnapshot: AgentPermissionSnapshotRecord
  readonly profile: AgentProfileRecord
  readonly repository: MemoryAgentsRepository
  readonly resources: readonly AgentScenarioResourceReference[]
  readonly run: AgentRunRecord
  readonly service: AgentsService
  readonly step: AgentRunStepRecord
  readonly toolInvocation: AgentToolInvocationRecord
  readonly toolsService: ToolsService
  readonly workspaceId: string | null
}

export const createCompletedAgentRunScenarioEffect = Effect.fn(
  "agents.testing.scenarios.createCompletedRun"
)(function* (options: CreateCompletedAgentRunScenarioOptions = {}) {
  const organizationId = options.organizationId ?? "org_agents_scenario"
  const workspaceId =
    options.workspaceId === undefined ? "workspace_agents_scenario" : options.workspaceId
  const actorUserId = options.actorUserId ?? "user_agents_scenario"
  const toolId = options.toolId ?? "test.generate_export"
  const toolName = options.toolName ?? "test_generate_export"
  const artifactLabel = options.artifactLabel ?? "Evidence Packet"
  const artifactResourceId = options.artifactResourceId ?? "export_artifact_agents_scenario"
  const artifactStorageObjectId =
    options.artifactStorageObjectId === undefined
      ? "obj_agents_scenario"
      : options.artifactStorageObjectId
  const auditRepository = createMemoryAuditEventRepository()
  const auditService = createAuditService({
    createId: createSequentialIdFactory("audit_agents_scenario"),
    getRepository: () => auditRepository,
    now: () => agentsTestDate,
  })
  const repository = createMemoryAgentsRepository()
  const toolsService = createToolsService({
    tools: [
      createRegisteredTool(
        defineTool({
          description: "Generate a deterministic test export.",
          executeEffect: () => Effect.succeed({ ok: true }),
          id: toolId,
          inputSchema: z.object({
            title: z.string(),
          }),
          needsApproval: true,
          outputSchema: z.object({
            ok: z.boolean(),
          }),
          requiredPermissions: [
            {
              permissions: ["write"],
              resource: "test_export",
            },
          ],
          toolName,
        })
      ),
    ],
  })
  const service = createAgentsService({
    artifactLinks: createAgentArtifactLinkValidator({
      exportArtifact: (input) =>
        Effect.succeed(
          input.resourceId === artifactResourceId
            ? { organizationId, workspaceId: workspaceId ?? null }
            : null
        ),
      storageObject: (input) =>
        Effect.succeed(input.resourceId === artifactStorageObjectId ? { organizationId } : null),
    }),
    audit: auditService,
    createApprovalRequestId: () => "agent_approval_agents_scenario",
    createArtifactId: () => "agent_artifact_agents_scenario",
    createPermissionSnapshotId: () => "agent_permission_agents_scenario",
    createProfileId: () => "agent_profile_agents_scenario",
    createRunId: () => "agent_run_agents_scenario",
    createStepId: () => "agent_step_agents_scenario",
    createToolInvocationId: () => "agent_tool_agents_scenario",
    getRepository: () => repository,
    now: () => agentsTestDate,
    persistenceMode: "direct",
    tools: toolsService,
  })
  const context = {
    actor: {
      id: actorUserId,
      type: "user",
    },
    authorization: {
      actor: {
        organizationId,
        type: "user",
        userId: actorUserId,
        workspaceId,
      },
      permissionGrants: createScenarioPermissionGrants(),
    },
    correlationId: "corr_agents_scenario",
    organizationId,
    requestId: "req_agents_scenario",
    workspaceId,
  } satisfies AgentOrganizationContext
  const profile = yield* service.createAgentProfileEffect(context, {
    defaultModelProfile: "fast",
    description: "Deterministic agent scenario profile.",
    name: "Scenario Agent",
    slug: "scenario-agent",
  })
  const started = yield* service.startAgentRunEffect(context, {
    agentProfileId: profile.id,
    allowedToolIds: [toolId],
    modelProfile: "fast",
    objective: "Create a deterministic export artifact.",
    origin: "api",
    permissions: ["test_export:write"],
    workspaceId,
  })
  const approvalResult = yield* service.requestAgentToolApprovalEffect(context, {
    agentRunId: started.run.id,
    input: {
      title: "Evidence Packet",
    },
    reason: "The scenario export tool requires approval.",
    toolCallId: "tool_call_agents_scenario",
    toolId,
    toolName,
  })
  const approval = yield* service.resolveAgentApprovalEffect(context, {
    approvalRequestId: approvalResult.approval.id,
    resolvedByUserId: actorUserId,
    status: "approved",
  })
  const toolInvocation = yield* service.recordAgentToolInvocationEffect(context, {
    agentRunId: started.run.id,
    output: {
      ok: true,
    },
    redactedOutputJson: {
      ok: true,
    },
    status: "completed",
    toolCallId: "tool_call_agents_scenario",
    toolId,
    toolName,
  })
  const step = yield* service.recordAgentStepEffect(context, {
    agentRunId: started.run.id,
    kind: "tool_call",
    sequence: 0,
    status: "completed",
    summary: "Generated an export artifact.",
    title: "Generate export",
    toolInvocationId: toolInvocation.id,
  })
  const artifact = yield* service.recordAgentArtifactEffect(context, {
    agentRunId: started.run.id,
    artifactType: "export",
    label: artifactLabel,
    resourceId: artifactResourceId,
    resourceType: "export_artifact",
    storageObjectId: artifactStorageObjectId,
  })
  const completedRun = yield* service.completeAgentRunEffect(context, {
    agentRunId: started.run.id,
  })
  const auditEvents = yield* auditService.listAuditEventsEffect({
    limit: 50,
    organizationId,
  })

  return {
    approval,
    artifact,
    actorUserId,
    auditEvents,
    auditService,
    cleanupHints: createCompletedAgentRunCleanupHints({
      approval,
      artifact,
      permissionSnapshot: started.permissionSnapshot,
      profile,
      run: completedRun,
      step,
      toolInvocation,
    }),
    completedRun,
    context,
    organizationId,
    permissionSnapshot: started.permissionSnapshot,
    profile,
    repository,
    resources: createCompletedAgentRunResources({
      approval,
      artifact,
      permissionSnapshot: started.permissionSnapshot,
      profile,
      run: completedRun,
      step,
      toolInvocation,
    }),
    run: started.run,
    service,
    step,
    toolInvocation,
    toolsService,
    workspaceId,
  } satisfies CompletedAgentRunScenario
})

function createCompletedAgentRunResources(input: {
  readonly approval: AgentApprovalRequestRecord
  readonly artifact: AgentArtifactRecord
  readonly permissionSnapshot: AgentPermissionSnapshotRecord
  readonly profile: AgentProfileRecord
  readonly run: AgentRunRecord
  readonly step: AgentRunStepRecord
  readonly toolInvocation: AgentToolInvocationRecord
}): readonly AgentScenarioResourceReference[] {
  return [
    scenarioResource("agent_profile", input.profile.id, input.profile.name),
    scenarioResource("agent_run", input.run.id),
    scenarioResource("agent_permission_snapshot", input.permissionSnapshot.id),
    scenarioResource("agent_approval_request", input.approval.id),
    scenarioResource("agent_tool_invocation", input.toolInvocation.id),
    scenarioResource("agent_run_step", input.step.id),
    scenarioResource("agent_artifact", input.artifact.id, input.artifact.label),
  ]
}

function createCompletedAgentRunCleanupHints(input: {
  readonly approval: AgentApprovalRequestRecord
  readonly artifact: AgentArtifactRecord
  readonly permissionSnapshot: AgentPermissionSnapshotRecord
  readonly profile: AgentProfileRecord
  readonly run: AgentRunRecord
  readonly step: AgentRunStepRecord
  readonly toolInvocation: AgentToolInvocationRecord
}): readonly AgentScenarioCleanupHint[] {
  return [
    scenarioCleanupHint(10, "delete", "agent_artifact", input.artifact.id),
    scenarioCleanupHint(20, "delete", "agent_run_step", input.step.id),
    scenarioCleanupHint(30, "delete", "agent_tool_invocation", input.toolInvocation.id),
    scenarioCleanupHint(40, "delete", "agent_approval_request", input.approval.id),
    scenarioCleanupHint(50, "delete", "agent_permission_snapshot", input.permissionSnapshot.id),
    scenarioCleanupHint(60, "delete", "agent_run", input.run.id),
    scenarioCleanupHint(70, "delete", "agent_profile", input.profile.id),
  ]
}

function scenarioResource(
  resourceType: string,
  resourceId: string,
  label?: string | null
): AgentScenarioResourceReference {
  return {
    label: label ?? null,
    resourceId,
    resourceType,
  }
}

function scenarioCleanupHint(
  order: number,
  operation: AgentScenarioCleanupHint["operation"],
  resourceType: string,
  resourceId: string
): AgentScenarioCleanupHint {
  return {
    operation,
    order,
    resourceId,
    resourceType,
  }
}

function createScenarioPermissionGrants(): readonly AccessPermissionGrant[] {
  return [
    { permissions: ["create", "update"], resource: "agent_approval" },
    { permissions: ["create"], resource: "agent_artifact" },
    { permissions: ["create"], resource: "agent_profile" },
    { permissions: ["create", "read", "update"], resource: "agent_run" },
    { permissions: ["invoke"], resource: "agent_tool" },
    { permissions: ["write"], resource: "test_export" },
  ]
}

function createSequentialIdFactory(prefix: string): () => string {
  let sequence = 0

  return () => `${prefix}_${++sequence}`
}
