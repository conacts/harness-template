import { Effect } from "effect"

import type { ToolDescriptor, ToolExecutionContext, RegisteredTool } from "./tool.js"
import { ToolDefinitionError, ToolNotFoundError, type ToolsServiceError } from "./errors.js"

export const toolIdPattern =
  /^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*(?:\.[a-z][a-z0-9]*(?:[-_][a-z0-9]+)*)+$/

export const toolNamePattern = /^[A-Za-z_$][A-Za-z0-9_$]*$/

const toolPermissionSegmentPattern = /^[a-z][a-z0-9]*(?:[-_:][a-z0-9]+)*$/

export type ToolRegistry = {
  readonly executeToolEffect: (input: ExecuteToolInput) => Effect.Effect<unknown, ToolsServiceError>
  readonly getToolEffect: (toolId: string) => Effect.Effect<RegisteredTool, ToolNotFoundError>
  readonly listToolsEffect: () => Effect.Effect<readonly ToolDescriptor[]>
}

export type CreateToolRegistryOptions = {
  readonly tools: readonly RegisteredTool[]
}

export type ExecuteToolInput = {
  readonly toolId: string
  readonly context: ToolExecutionContext
  readonly input: unknown
}

export const createToolRegistryEffect = Effect.fn("tools.registry.create")(function* (
  options: CreateToolRegistryOptions
) {
  yield* validateRegisteredToolsEffect(options.tools)

  const tools = new Map(options.tools.map((tool) => [tool.descriptor.id, tool]))

  const listToolsEffect = Effect.fn("tools.registry.listTools")(() =>
    Effect.succeed(options.tools.map((tool) => tool.descriptor))
  )
  const getToolEffect = Effect.fn("tools.registry.getTool")(function* (toolId: string) {
    const tool = tools.get(toolId)

    if (!tool) {
      return yield* Effect.fail(new ToolNotFoundError({ toolId }))
    }

    return tool
  })
  const executeToolEffect = Effect.fn("tools.registry.executeTool")(function* (
    request: ExecuteToolInput
  ) {
    const tool = yield* getToolEffect(request.toolId)

    return yield* tool.executeEffect({
      context: request.context,
      input: request.input,
    })
  })

  return {
    executeToolEffect,
    getToolEffect,
    listToolsEffect,
  } satisfies ToolRegistry
})

const validateRegisteredToolsEffect = Effect.fn("tools.registry.validateTools")(function* (
  tools: readonly RegisteredTool[]
) {
  const seenIds = new Set<string>()
  const seenNames = new Set<string>()

  for (const tool of tools) {
    yield* validateToolDescriptorEffect(tool.descriptor)

    if (seenIds.has(tool.descriptor.id)) {
      return yield* Effect.fail(
        new ToolDefinitionError({
          toolId: tool.descriptor.id,
          reason: "Tool ids must be unique.",
        })
      )
    }

    if (seenNames.has(tool.descriptor.toolName)) {
      return yield* Effect.fail(
        new ToolDefinitionError({
          toolId: tool.descriptor.id,
          reason: `Tool names must be unique. Duplicate toolName: ${tool.descriptor.toolName}.`,
        })
      )
    }

    seenIds.add(tool.descriptor.id)
    seenNames.add(tool.descriptor.toolName)
  }
})

const validateToolDescriptorEffect = Effect.fn("tools.registry.validateDescriptor")(function* (
  descriptor: ToolDescriptor
) {
  if (!toolIdPattern.test(descriptor.id)) {
    return yield* Effect.fail(
      new ToolDefinitionError({
        toolId: descriptor.id,
        reason: "Tool id must use lowercase dot-separated segments, for example documents.parse.",
      })
    )
  }

  if (!toolNamePattern.test(descriptor.toolName)) {
    return yield* Effect.fail(
      new ToolDefinitionError({
        toolId: descriptor.id,
        reason: "Tool name must be an AI SDK-safe object key, for example documents_parse.",
      })
    )
  }

  for (const actionId of descriptor.requiredActionIds) {
    if (!toolIdPattern.test(actionId)) {
      return yield* Effect.fail(
        new ToolDefinitionError({
          toolId: descriptor.id,
          reason: `Required action id ${actionId} is invalid.`,
        })
      )
    }
  }

  for (const requirement of descriptor.requiredPermissions) {
    if (!toolPermissionSegmentPattern.test(requirement.resource)) {
      return yield* Effect.fail(
        new ToolDefinitionError({
          toolId: descriptor.id,
          reason: `Permission resource ${requirement.resource} is invalid.`,
        })
      )
    }

    if (requirement.permissions.length === 0) {
      return yield* Effect.fail(
        new ToolDefinitionError({
          toolId: descriptor.id,
          reason: `Permission resource ${requirement.resource} must include at least one permission.`,
        })
      )
    }

    for (const permission of requirement.permissions) {
      if (!toolPermissionSegmentPattern.test(permission)) {
        return yield* Effect.fail(
          new ToolDefinitionError({
            toolId: descriptor.id,
            reason: `Permission ${permission} is invalid.`,
          })
        )
      }
    }
  }
})
