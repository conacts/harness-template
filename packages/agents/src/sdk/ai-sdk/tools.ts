import { Effect } from "effect"
import {
  tool as aiSdkTool,
  type ModelMessage,
  type Tool as AiSdkTool,
  type ToolApprovalResponse,
} from "ai"

import type { ToolApprovalInput, ToolDefinition } from "@repo/tools"

import type { AgentJsonObject, AgentOrganizationContext } from "../../agents.js"
import { AgentsSdkAdapterError } from "../../errors.js"
import type { AgentsService } from "../../service/index.js"
import { evaluateAgentToolApprovalEffect, executeAgentToolEffect } from "../../tool-execution.js"
import {
  agentWorkflowToolContextSchema,
  createAgentWorkflowServiceContext,
  createAgentToolExecutionContext,
  type AgentWorkflowToolContext,
} from "./context.js"
import { withWorkflowToolApproval } from "./workflow-tool-approval-compat.js"

export type AgentAiSdkToolOptions = {
  readonly agents: AgentsService
  readonly context: AgentOrganizationContext
  readonly run: { readonly id: string }
}

export type AgentAiSdkToolApprovalOptions = {
  readonly context: AgentWorkflowToolContext
  readonly messages: ModelMessage[]
  readonly toolCallId: string
}

export function createAgentAiSdkTool<TInput, TOutput, TError>(
  definition: ToolDefinition<TInput, TOutput, TError>,
  options: AgentAiSdkToolOptions
): AiSdkTool<TInput, TOutput, AgentWorkflowToolContext> {
  const approval = createAgentAiSdkToolApproval(definition, options)

  return withWorkflowToolApproval(
    aiSdkTool<TInput, TOutput, AgentWorkflowToolContext>({
      contextSchema: agentWorkflowToolContextSchema,
      description: definition.description,
      inputSchema: definition.inputSchema,
      metadata: {
        package: "@repo/agents",
        requiredPermissions: definition.requiredPermissions.map((requirement) => ({
          permissions: [...requirement.permissions],
          resource: requirement.resource,
        })),
        toolId: definition.id,
      },
      outputSchema: definition.outputSchema,
      strict: definition.strict,
      type: "function",
      execute: async (input, executionOptions) => {
        const toolContext = executionOptions.context
        const context = createAgentWorkflowServiceContext(toolContext)
        const executionContext = createAgentToolExecutionContext(toolContext)

        return Effect.runPromise(
          executeAgentToolEffect({
            agents: options.agents,
            agentRunId: toolContext.agentRunId,
            approvalMessages: executionOptions.messages,
            context,
            definition,
            executionContext,
            input,
            toolCallId: executionOptions.toolCallId,
          }).pipe(
            Effect.map(({ output }) => output),
            Effect.mapError(
              (cause) =>
                new AgentsSdkAdapterError({
                  cause,
                  operation: "executeAiSdkTool",
                })
            )
          )
        )
      },
    }),
    approval
  )
}

export function createAgentAiSdkToolApproval<TInput, TOutput, TError>(
  definition: ToolDefinition<TInput, TOutput, TError>,
  options: AgentAiSdkToolOptions
) {
  return async (
    toolInput: ToolApprovalInput<TInput>,
    executionOptions: AgentAiSdkToolApprovalOptions
  ): Promise<boolean> => {
    const context = createAgentWorkflowServiceContext(executionOptions.context)
    const executionContext = createAgentToolExecutionContext(executionOptions.context)
    const approvalRequired = await Effect.runPromise(
      evaluateAgentToolApprovalEffect({
        agents: options.agents,
        agentRunId: executionOptions.context.agentRunId,
        approvalMessages: executionOptions.messages,
        context,
        definition,
        executionContext,
        input: toolInput,
        toolCallId: executionOptions.toolCallId,
      }).pipe(
        Effect.mapError(
          (cause) =>
            new AgentsSdkAdapterError({
              cause,
              operation: "evaluateAiSdkToolApproval",
            })
        )
      )
    )

    if (!approvalRequired) {
      await Effect.runPromise(
        options.agents
          .recordAgentToolInvocationEffect(context, {
            agentRunId: executionOptions.context.agentRunId,
            approvalRequired: false,
            input: toolInput,
            redactedInputJson: createToolRedactionSummary(
              definition.id,
              executionOptions.toolCallId,
              toolInput
            ),
            status: "pending",
            toolCallId: executionOptions.toolCallId,
            toolId: definition.id,
            toolName: definition.toolName,
          })
          .pipe(
            Effect.mapError(
              (cause) =>
                new AgentsSdkAdapterError({
                  cause,
                  operation: "recordAiSdkToolApprovalDecision",
                })
            )
          )
      )

      return false
    }

    await Effect.runPromise(
      options.agents
        .requestAgentToolApprovalEffect(context, {
          agentRunId: executionOptions.context.agentRunId,
          input: toolInput,
          metadataJson: createAiSdkApprovalMetadata({
            toolCallId: executionOptions.toolCallId,
            toolId: definition.id,
            toolName: definition.toolName,
          }),
          reason: `Tool ${definition.id} requires approval before execution.`,
          redactedInputJson: createToolRedactionSummary(
            definition.id,
            executionOptions.toolCallId,
            toolInput
          ),
          toolCallId: executionOptions.toolCallId,
          toolId: definition.id,
          toolName: definition.toolName,
        })
        .pipe(
          Effect.mapError(
            (cause) =>
              new AgentsSdkAdapterError({
                cause,
                operation: "requestAiSdkToolApproval",
              })
          )
        )
    )

    return true
  }
}

export function createAgentToolApprovalId(toolCallId: string): string {
  return `approval-${toolCallId}`
}

export function createAgentToolApprovalResponseMessage(input: {
  readonly approved: boolean
  readonly reason?: string
  readonly toolCallId: string
}): ModelMessage {
  const response: ToolApprovalResponse = {
    approvalId: createAgentToolApprovalId(input.toolCallId),
    approved: input.approved,
    reason: input.reason,
    type: "tool-approval-response",
  }

  return {
    content: [response],
    role: "tool",
  }
}

function createAiSdkApprovalMetadata(input: {
  readonly toolCallId: string
  readonly toolId: string
  readonly toolName: string
}): AgentJsonObject {
  return {
    aiSdkApprovalId: createAgentToolApprovalId(input.toolCallId),
    toolCallId: input.toolCallId,
    toolId: input.toolId,
    toolName: input.toolName,
  }
}

function createToolRedactionSummary(
  toolId: string,
  toolCallId: string,
  value: unknown
): AgentJsonObject {
  return {
    present: value !== undefined,
    toolCallId,
    toolId,
  }
}
