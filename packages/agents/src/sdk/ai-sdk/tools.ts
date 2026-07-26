import { Effect } from "effect"
import {
  tool as aiSdkTool,
  type ModelMessage,
  type Tool as AiSdkTool,
  type ToolApprovalResponse,
} from "ai"

import {
  executeToolEffect,
  type ToolApprovalInput,
  type ToolDefinition,
  type ToolExecutionContext,
} from "@repo/tools"

import type { AgentJsonObject, AgentOrganizationContext } from "../../agents.js"
import { AgentsSdkAdapterError } from "../../errors.js"
import type { AgentsService } from "../../service/index.js"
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

        return await Effect.runPromise(
          executeAgentToolEffect({
            agents: options.agents,
            agentRunId: toolContext.agentRunId,
            context,
            definition,
            executionContext,
            input,
            toolCallId: executionOptions.toolCallId,
          })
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
  const needsApproval = definition.needsApproval

  return async (
    toolInput: ToolApprovalInput<TInput>,
    executionOptions: AgentAiSdkToolApprovalOptions
  ): Promise<boolean> => {
    const executionContext = createAgentToolExecutionContext(executionOptions.context)
    const approvalRequired =
      typeof needsApproval === "function"
        ? await needsApproval(toolInput, {
            context: executionContext,
            messages: executionOptions.messages,
            toolCallId: executionOptions.toolCallId,
          })
        : needsApproval

    if (!approvalRequired) {
      return false
    }

    const context = createAgentWorkflowServiceContext(executionOptions.context)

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

function executeAgentToolEffect<TInput, TOutput, TError>(input: {
  readonly agentRunId: string
  readonly agents: AgentsService
  readonly context: AgentOrganizationContext
  readonly definition: ToolDefinition<TInput, TOutput, TError>
  readonly executionContext: ToolExecutionContext
  readonly input: TInput
  readonly toolCallId: string
}) {
  return Effect.gen(function* () {
    yield* input.agents.preflightAgentToolInvocationEffect(input.context, {
      agentRunId: input.agentRunId,
      input: input.input,
      toolCallId: input.toolCallId,
      toolId: input.definition.id,
      toolName: input.definition.toolName,
    })

    const output = yield* executeToolEffect(input.definition, {
      context: input.executionContext,
      input: input.input,
    }).pipe(
      Effect.catch((cause) =>
        input.agents
          .recordAgentToolInvocationEffect(input.context, {
            agentRunId: input.agentRunId,
            error: cause,
            failedAt: new Date(),
            input: input.input,
            redactedInputJson: createToolRedactionSummary(
              input.definition.id,
              input.toolCallId,
              input.input
            ),
            status: "failed",
            toolCallId: input.toolCallId,
            toolId: input.definition.id,
            toolName: input.definition.toolName,
          })
          .pipe(
            Effect.flatMap(() =>
              Effect.fail(
                new AgentsSdkAdapterError({
                  cause,
                  operation: "executeAiSdkTool",
                })
              )
            )
          )
      )
    )

    yield* input.agents.recordAgentToolInvocationEffect(input.context, {
      agentRunId: input.agentRunId,
      completedAt: new Date(),
      input: input.input,
      output,
      redactedInputJson: createToolRedactionSummary(
        input.definition.id,
        input.toolCallId,
        input.input
      ),
      redactedOutputJson: createToolRedactionSummary(input.definition.id, input.toolCallId, output),
      status: "completed",
      toolCallId: input.toolCallId,
      toolId: input.definition.id,
      toolName: input.definition.toolName,
    })

    return output
  }).pipe(
    Effect.mapError((cause) =>
      cause instanceof AgentsSdkAdapterError
        ? cause
        : new AgentsSdkAdapterError({
            cause,
            operation: "executeAiSdkTool",
          })
    )
  )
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
