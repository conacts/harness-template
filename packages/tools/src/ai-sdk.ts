import { Effect } from "effect"
import {
  tool as aiSdkTool,
  type SingleToolApprovalFunction,
  type Tool as AiSdkTool,
  type ToolApprovalStatus,
  type ToolExecutionOptions,
  type ToolSet,
} from "ai"

import { ToolDefinitionError, ToolExecutionError, isToolPrimitiveError } from "./errors.js"
import {
  executeToolEffect,
  type ToolDefinition,
  type ToolExecutionContext,
  type ToolApprovalInput,
  type ToolNeedsApproval,
} from "./tool.js"

export type AiSdkToolContextProvider<TInput> = (
  input: ToolApprovalInput<TInput>,
  options: ToolExecutionOptions<ToolExecutionContext>
) => ToolExecutionContext | PromiseLike<ToolExecutionContext>

export type ToAiSdkToolOptions<TInput> = {
  readonly getExecutionContext: AiSdkToolContextProvider<TInput>
}

type AiSdkToolOutput<TOutput> = [TOutput] extends [never] ? unknown : TOutput

export function toAiSdkTool<TInput, TOutput, TError = never>(
  definition: ToolDefinition<TInput, AiSdkToolOutput<TOutput>, TError>,
  options: ToAiSdkToolOptions<TInput>
): AiSdkTool<TInput, AiSdkToolOutput<TOutput>, ToolExecutionContext> {
  return aiSdkTool<TInput, AiSdkToolOutput<TOutput>, ToolExecutionContext>({
    description: definition.description,
    inputExamples: definition.inputExamples,
    inputSchema: definition.inputSchema,
    metadata: {
      package: "@repo/tools",
      requiredPermissions: definition.requiredPermissions.map((requirement) => ({
        permissions: [...requirement.permissions],
        resource: requirement.resource,
      })),
      toolId: definition.id,
    },
    onInputAvailable: definition.onInputAvailable,
    onInputDelta: definition.onInputDelta,
    onInputStart: definition.onInputStart,
    outputSchema: definition.outputSchema,
    providerOptions: definition.providerOptions,
    strict: definition.strict,
    toModelOutput: definition.toModelOutput,
    execute: async (
      input: TInput,
      executionOptions: ToolExecutionOptions<ToolExecutionContext>
    ) => {
      const context = await options.getExecutionContext(input, executionOptions)

      return await Effect.runPromise(
        executeToolEffect(definition, {
          context,
          input,
        }).pipe(
          Effect.mapError((error) =>
            isToolPrimitiveError(error)
              ? error
              : new ToolExecutionError({
                  cause: error,
                  toolId: definition.id,
                })
          )
        )
      )
    },
  })
}

export function toAiSdkTools<TInput, TOutput, TError = never>(
  definitions: readonly ToolDefinition<TInput, AiSdkToolOutput<TOutput>, TError>[],
  options: ToAiSdkToolOptions<TInput>
): ToolSet {
  const tools: ToolSet = {}

  for (const definition of definitions) {
    if (tools[definition.toolName] !== undefined) {
      throw new ToolDefinitionError({
        reason: `AI SDK tool names must be unique. Duplicate toolName: ${definition.toolName}.`,
        toolId: definition.id,
      })
    }

    tools[definition.toolName] = toAiSdkTool(definition, options)
  }

  return tools
}

export function createAiSdkToolApproval<TInput, TOutput, TError = never>(
  definition: ToolDefinition<TInput, AiSdkToolOutput<TOutput>, TError>,
  options: ToAiSdkToolOptions<TInput>
): SingleToolApprovalFunction<TInput, ToolExecutionContext, unknown> {
  const needsApproval: ToolNeedsApproval<TInput> = definition.needsApproval

  if (typeof needsApproval !== "function") {
    const approvalStatus: ToolApprovalStatus = needsApproval ? "user-approval" : "not-applicable"

    return () => approvalStatus
  }

  return async (input, approvalOptions) => {
    const context = await options.getExecutionContext(input, {
      context: approvalOptions.toolContext,
      messages: approvalOptions.messages,
      toolCallId: approvalOptions.toolCallId,
    })
    const approvalRequired = await needsApproval(input, {
      context,
      messages: approvalOptions.messages,
      toolCallId: approvalOptions.toolCallId,
    })

    return approvalRequired ? "user-approval" : "not-applicable"
  }
}
