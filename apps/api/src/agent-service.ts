import { createAgentsService } from "@repo/agents"
import { createAgentsApiService, type AgentsApiService } from "@repo/api"
import type { ToolsService } from "@repo/tools"

export type CreateApiAgentsServiceOptions = {
  readonly includeHarnessDevTools?: boolean
}

export async function createApiAgentsService(
  options: CreateApiAgentsServiceOptions = {}
): Promise<AgentsApiService> {
  const tools = options.includeHarnessDevTools ? await createHarnessDevToolsService() : undefined

  return createAgentsApiService({
    agents: createAgentsService({
      tools,
    }),
  })
}

export function shouldIncludeHarnessDevTools(input: {
  readonly isDeploymentRuntime: boolean
  readonly nodeEnv: "development" | "production" | "test"
}): boolean {
  return !input.isDeploymentRuntime && input.nodeEnv !== "production"
}

async function createHarnessDevToolsService(): Promise<ToolsService> {
  // Keep registry construction behind the explicit local/test runtime gate.
  const tools = await import("@repo/tools/testing")

  return tools.createHarnessDevToolsService()
}
