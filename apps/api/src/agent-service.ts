import type { AgentsApiService } from "@repo/api"

export type CreateApiAgentsServiceOptions = {
  readonly agentRuntime?: {
    readonly serviceToken: string
    readonly url: string
  }
  readonly includeHarnessDevTools?: boolean
}

export async function createApiAgentsService(
  options: CreateApiAgentsServiceOptions = {}
): Promise<AgentsApiService> {
  const [
    { createAgentsService },
    { createAgentRunDispatchClient, createAgentsApiService },
    { createAgentRuntimeToolsService },
  ] = await Promise.all([
    import("@repo/agents"),
    import("@repo/api"),
    import("@repo/agent-runtime-tools"),
  ])
  const tools = await createAgentRuntimeToolsService({
    includeHarnessDevTools: options.includeHarnessDevTools ?? false,
    packageName: "apps/api",
  })

  return createAgentsApiService({
    agents: createAgentsService({
      tools,
    }),
    runtimeDispatcher: options.agentRuntime
      ? createAgentRunDispatchClient({
          baseUrl: options.agentRuntime.url,
          serviceToken: options.agentRuntime.serviceToken,
        })
      : undefined,
  })
}

export function shouldIncludeHarnessDevTools(input: {
  readonly isDeploymentRuntime: boolean
  readonly nodeEnv: "development" | "production" | "test"
}): boolean {
  return !input.isDeploymentRuntime && input.nodeEnv !== "production"
}
