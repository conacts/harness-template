import { Effect } from "effect"
import {
  tool as aiSdkTool,
  type Tool as AiSdkTool,
  type ToolExecutionOptions,
  type ToolSet,
} from "ai"

import { ToolExecutionError, isToolPrimitiveError } from "./errors.js"
import { executeToolEffect, type ToolDefinition, type ToolExecutionContext } from "./tool.js"

export type AiSdkToolContextProvider<TInput> = (
  input: TInput,
  options: ToolExecutionOptions<ToolExecutionContext>
) => ToolExecutionContext | PromiseLike<ToolExecutionContext>

export type ToAiSdkToolOptions<TInput> = {
  readonly getExecutionContext: AiSdkToolContextProvider<TInput>
}

type AiSdkToolOutput<TOutput> = [TOutput] extends [never] ? unknown : TOutput

export function toAiSdkTool<TInput, TOutput, TError = never>(
  definition: ToolDefinition<TInput, AiSdkToolOutput<TOutput>, TError>,
  options: ToAiSdkToolOptions<TInput>
): AiSdkTool<TInput, AiSdkToolOutput<TOutput>> {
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
    needsApproval: definition.needsApproval,
    onInputAvailable: definition.onInputAvailable,
    onInputDelta: definition.onInputDelta,
    onInputStart: definition.onInputStart,
    outputSchema: definition.outputSchema,
    providerOptions: definition.providerOptions,
    strict: definition.strict,
    title: definition.title,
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
    tools[definition.toolName] = toAiSdkTool(definition, options)
  }

  return tools
}
