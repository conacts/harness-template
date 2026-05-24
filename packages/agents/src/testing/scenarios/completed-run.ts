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
import { createAgentsService } from "../../service/index.js"
import type { AgentsService } from "../../service/index.js"
import { createMemoryAgentsRepository, type MemoryAgentsRepository } from "../repository.js"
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
  readonly auditEvents: readonly AuditEventRecord[]
  readonly auditService: AuditService
  readonly completedRun: AgentRunRecord
  readonly context: AgentOrganizationContext
  readonly permissionSnapshot: AgentPermissionSnapshotRecord
  readonly profile: AgentProfileRecord
  readonly repository: MemoryAgentsRepository
  readonly run: AgentRunRecord
  readonly service: AgentsService
  readonly step: AgentRunStepRecord
  readonly toolInvocation: AgentToolInvocationRecord
  readonly toolsService: ToolsService
}

export const createCompletedAgentRunScenarioEffect = Effect.fn(
  "agents.testing.scenarios.createCompletedRun"
)(function* (options: CreateCompletedAgentRunScenarioOptions = {}) {
  const organizationId = options.organizationId ?? "org_agents_scenario"
  const workspaceId = options.workspaceId ?? "workspace_agents_scenario"
  const actorUserId = options.actorUserId ?? "user_agents_scenario"
  const toolId = options.toolId ?? "test.generate_export"
  const toolName = options.toolName ?? "test_generate_export"
  const artifactLabel = options.artifactLabel ?? "Evidence Packet"
  const artifactResourceId = options.artifactResourceId ?? "export_artifact_agents_scenario"
  const artifactStorageObjectId = options.artifactStorageObjectId ?? "obj_agents_scenario"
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
    tools: toolsService,
  })
  const context = {
    actor: {
      id: actorUserId,
      type: "user",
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
    auditEvents,
    auditService,
    completedRun,
    context,
    permissionSnapshot: started.permissionSnapshot,
    profile,
    repository,
    run: started.run,
    service,
    step,
    toolInvocation,
    toolsService,
  } satisfies CompletedAgentRunScenario
})

function createSequentialIdFactory(prefix: string): () => string {
  let sequence = 0

  return () => `${prefix}_${++sequence}`
}
