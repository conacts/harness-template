import { Effect } from "effect"

import type { ToolDescriptor, RegisteredTool } from "./tool.js"
import { createToolRegistryEffect, type ExecuteToolInput } from "./registry.js"
import type { ToolsServiceError } from "./errors.js"

export type ToolsHealth = {
  readonly toolCount: number
  readonly ok: true
  readonly packageName: string
}

export type ToolsServiceEffect<T> = Effect.Effect<T, ToolsServiceError>

export type ToolsService = {
  readonly checkHealthEffect: () => ToolsServiceEffect<ToolsHealth>
  readonly executeToolEffect: (input: ExecuteToolInput) => ToolsServiceEffect<unknown>
  readonly getToolEffect: (toolId: string) => ToolsServiceEffect<RegisteredTool>
  readonly listToolsEffect: () => ToolsServiceEffect<readonly ToolDescriptor[]>
}

export type CreateToolsServiceOptions = {
  readonly tools?: readonly RegisteredTool[]
  readonly packageName?: string
}

export function createToolsService(options: CreateToolsServiceOptions = {}): ToolsService {
  const tools = options.tools ?? []
  const packageName = options.packageName ?? "@repo/tools"
  const resolveRegistryEffect = Effect.fn("tools.service.resolveRegistry")(function* () {
    return yield* createToolRegistryEffect({ tools })
  })
  const checkHealthEffect = Effect.fn("tools.service.checkHealth")(() =>
    Effect.succeed({
      toolCount: tools.length,
      ok: true,
      packageName,
    } satisfies ToolsHealth)
  )
  const listToolsEffect = Effect.fn("tools.service.listTools")(function* () {
    const registry = yield* resolveRegistryEffect()

    return yield* registry.listToolsEffect()
  })
  const getToolEffect = Effect.fn("tools.service.getTool")(function* (toolId: string) {
    const registry = yield* resolveRegistryEffect()

    return yield* registry.getToolEffect(toolId)
  })
  const executeToolEffect = Effect.fn("tools.service.executeTool")(function* (
    input: ExecuteToolInput
  ) {
    const registry = yield* resolveRegistryEffect()

    return yield* registry.executeToolEffect(input)
  })

  return {
    checkHealthEffect,
    executeToolEffect,
    getToolEffect,
    listToolsEffect,
  }
}
