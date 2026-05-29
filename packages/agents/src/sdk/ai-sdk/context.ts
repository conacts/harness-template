import { z } from "zod/v4"

import type { AccessPermissionGrant } from "@repo/access"
import type { ToolExecutionContext } from "@repo/tools"

import type {
  AgentAccessAuthorizationInput,
  AgentActor,
  AgentOrganizationContext,
} from "../../agents.js"
import type { AgentPermissionSnapshotRecord, AgentRunRecord } from "../../repository/index.js"

export const agentWorkflowRuntimeActionIds = [
  "agents.approval.request",
  "agents.artifact.record",
  "agents.run.complete",
  "agents.run.fail",
  "agents.run.step.record",
  "agents.tool.approval.request",
  "agents.tool.invoke",
] as const

export type AgentWorkflowRuntimeContext = {
  readonly actor: AgentActor
  readonly authorization: AgentAccessAuthorizationInput
  readonly agentRunId: string
  readonly chatId?: string | null
  readonly correlationId?: string | null
  readonly organizationId: string
  readonly requestId?: string | null
  readonly triggerMessageId?: string | null
  readonly workspaceId?: string | null
  readonly workflowRunId?: string | null
}

export type AgentWorkflowToolContext = AgentWorkflowRuntimeContext & {
  readonly toolId: string
  readonly toolName: string
}

export const agentWorkflowRuntimeContextSchema = z.object({
  actor: z.object({
    id: z.string().nullable().optional(),
    type: z.enum(["user", "api_key", "agent", "system", "workflow"]),
  }),
  authorization: z.object({
    actor: z.object({ type: z.string().min(1) }).passthrough(),
    allowedActionIds: z.array(z.string().min(1)).optional(),
    permissionGrants: z
      .array(
        z.object({
          permissions: z.array(z.string().min(1)),
          resource: z.string().min(1),
        })
      )
      .optional(),
  }),
  agentRunId: z.string().min(1),
  chatId: z.string().nullable().optional(),
  correlationId: z.string().nullable().optional(),
  organizationId: z.string().min(1),
  requestId: z.string().nullable().optional(),
  triggerMessageId: z.string().nullable().optional(),
  workspaceId: z.string().nullable().optional(),
  workflowRunId: z.string().nullable().optional(),
})

export const agentWorkflowToolContextSchema = agentWorkflowRuntimeContextSchema.extend({
  toolId: z.string().min(1),
  toolName: z.string().min(1),
})

export type CreateAgentWorkflowRuntimeContextInput = {
  readonly context: AgentOrganizationContext
  readonly permissionSnapshot: AgentPermissionSnapshotRecord
  readonly run: AgentRunRecord
}

export function createAgentWorkflowRuntimeContext(
  input: CreateAgentWorkflowRuntimeContextInput
): AgentWorkflowRuntimeContext {
  assertPermissionSnapshotMatchesRun(input.permissionSnapshot, input.run)

  return {
    actor: createAgentRunActor(input.run),
    authorization: createAgentRunAuthorization(input),
    agentRunId: input.run.id,
    chatId: input.run.chatId,
    correlationId: input.run.correlationId ?? input.context.correlationId ?? null,
    organizationId: input.run.organizationId,
    requestId: input.run.requestId ?? input.context.requestId ?? null,
    triggerMessageId: input.run.triggerMessageId,
    workspaceId: input.run.workspaceId,
    workflowRunId: input.run.workflowRunId,
  }
}

export function createAgentWorkflowServiceContext(
  runtimeContext: AgentWorkflowRuntimeContext
): AgentOrganizationContext {
  return {
    actor: runtimeContext.actor,
    authorization: runtimeContext.authorization,
    correlationId: runtimeContext.correlationId ?? null,
    organizationId: runtimeContext.organizationId,
    requestId: runtimeContext.requestId ?? null,
    workspaceId: runtimeContext.workspaceId ?? null,
  }
}

export function createAgentWorkflowToolContext(input: {
  readonly runtimeContext: AgentWorkflowRuntimeContext
  readonly toolId: string
  readonly toolName: string
}): AgentWorkflowToolContext {
  return {
    ...input.runtimeContext,
    toolId: input.toolId,
    toolName: input.toolName,
  }
}

export function createAgentToolExecutionContext(
  context: AgentWorkflowToolContext
): ToolExecutionContext {
  const actor =
    context.actor.id === null || context.actor.id === undefined
      ? { type: context.actor.type }
      : { id: context.actor.id, type: context.actor.type }

  return {
    actor,
    agentRunId: context.agentRunId,
    authorization: context.authorization,
    chatId: context.chatId ?? null,
    correlationId: context.correlationId ?? null,
    messageId: context.triggerMessageId ?? null,
    organizationId: context.organizationId,
    requestId: context.requestId ?? null,
    workspaceId: context.workspaceId ?? null,
    workflowRunId: context.workflowRunId ?? null,
  }
}

export function createAgentToolsContext(input: {
  readonly runtimeContext: AgentWorkflowRuntimeContext
  readonly tools: readonly { readonly id: string; readonly toolName: string }[]
}): Record<string, AgentWorkflowToolContext> {
  const toolsContext: Record<string, AgentWorkflowToolContext> = {}

  for (const tool of input.tools) {
    toolsContext[tool.toolName] = createAgentWorkflowToolContext({
      runtimeContext: input.runtimeContext,
      toolId: tool.id,
      toolName: tool.toolName,
    })
  }

  return toolsContext
}

function createAgentRunActor(run: AgentRunRecord): AgentActor {
  return {
    id: run.id,
    type: "agent",
  }
}

function createAgentRunAuthorization(input: {
  readonly permissionSnapshot: AgentPermissionSnapshotRecord
  readonly run: AgentRunRecord
}): AgentAccessAuthorizationInput {
  return {
    actor: {
      agentProfileId: input.run.agentProfileId,
      agentRunId: input.run.id,
      organizationId: input.run.organizationId,
      type: "agent",
      workspaceId: input.run.workspaceId,
    },
    allowedActionIds: [...agentWorkflowRuntimeActionIds],
    permissionGrants: permissionKeysToGrants(input.permissionSnapshot.permissionsJson),
  }
}

function permissionKeysToGrants(
  permissionKeys: readonly string[]
): readonly AccessPermissionGrant[] {
  const grants = new Map<string, Set<string>>()

  for (const permissionKey of permissionKeys) {
    const separatorIndex = permissionKey.indexOf(":")

    if (separatorIndex <= 0 || separatorIndex === permissionKey.length - 1) {
      throw new Error(`Invalid agent permission snapshot key: ${permissionKey}.`)
    }

    const resource = permissionKey.slice(0, separatorIndex)
    const permission = permissionKey.slice(separatorIndex + 1)
    const permissions = grants.get(resource) ?? new Set<string>()

    permissions.add(permission)
    grants.set(resource, permissions)
  }

  return [...grants.entries()]
    .map(([resource, permissions]) => ({
      permissions: [...permissions].sort(),
      resource,
    }))
    .sort((left, right) => left.resource.localeCompare(right.resource))
}

function assertPermissionSnapshotMatchesRun(
  permissionSnapshot: AgentPermissionSnapshotRecord,
  run: AgentRunRecord
) {
  if (
    permissionSnapshot.agentRunId !== run.id ||
    permissionSnapshot.organizationId !== run.organizationId ||
    permissionSnapshot.workspaceId !== run.workspaceId
  ) {
    throw new Error("Agent workflow runtime context requires the run permission snapshot.")
  }
}
