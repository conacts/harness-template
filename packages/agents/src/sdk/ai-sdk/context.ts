import { z } from "zod/v4"

import type { ToolExecutionContext } from "@repo/tools"

import type { AgentActor, AgentOrganizationContext } from "../../agents.js"
import type { AgentRunRecord } from "../../repository/index.js"

export type AgentWorkflowRuntimeContext = {
  readonly actor: AgentActor
  readonly agentRunId: string
  readonly conversationId?: string | null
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
  agentRunId: z.string().min(1),
  conversationId: z.string().nullable().optional(),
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
  readonly run: AgentRunRecord
}

export function createAgentWorkflowRuntimeContext(
  input: CreateAgentWorkflowRuntimeContextInput
): AgentWorkflowRuntimeContext {
  return {
    actor: input.context.actor,
    agentRunId: input.run.id,
    conversationId: input.run.conversationId,
    correlationId: input.run.correlationId ?? input.context.correlationId ?? null,
    organizationId: input.context.organizationId,
    requestId: input.run.requestId ?? input.context.requestId ?? null,
    triggerMessageId: input.run.triggerMessageId,
    workspaceId: input.run.workspaceId ?? input.context.workspaceId ?? null,
    workflowRunId: input.run.workflowRunId,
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
    conversationId: context.conversationId ?? null,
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
