import type { AgentsApiService } from "@repo/api"
import type { RegisteredTool, ToolsService } from "@repo/tools"

export type CreateApiAgentsServiceOptions = {
  readonly includeHarnessDevTools?: boolean
}

export async function createApiAgentsService(
  options: CreateApiAgentsServiceOptions = {}
): Promise<AgentsApiService> {
  const [{ createAgentsService }, { createAgentsApiService }, tools] = await Promise.all([
    import("@repo/agents"),
    import("@repo/api"),
    createApiToolsService(options),
  ])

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

async function createApiToolsService(
  options: CreateApiAgentsServiceOptions
): Promise<ToolsService> {
  const [{ createToolsService }, exportTools, harnessDevTools] = await Promise.all([
    import("@repo/tools"),
    createExportTools(),
    options.includeHarnessDevTools ? createHarnessDevTools() : Promise.resolve([]),
  ])

  return createToolsService({
    packageName: "apps/api",
    tools: [...exportTools, ...harnessDevTools],
  })
}

async function createExportTools(): Promise<readonly RegisteredTool[]> {
  const { createExportsService, createRegisteredMarkdownExportTool } = await import("@repo/exports")

  return [createRegisteredMarkdownExportTool(createExportsService())]
}

async function createHarnessDevTools(): Promise<readonly RegisteredTool[]> {
  // Keep registry construction behind the explicit local/test runtime gate.
  const tools = await import("@repo/tools/testing")

  return tools.createHarnessDevTools()
}
