import { afterEach, describe, expect, it, vi } from "vitest"

describe("API agent service", () => {
  afterEach(() => {
    vi.doUnmock("@repo/agents")
    vi.doUnmock("@repo/api")
    vi.doUnmock("@repo/exports")
    vi.doUnmock("@repo/tools")
    vi.doUnmock("@repo/tools/testing")
    vi.doUnmock("./export-service.js")
    vi.resetModules()
  })

  it("enables harness dev tools only outside deployments and production mode", async () => {
    vi.doMock("@repo/agents", () => {
      throw new Error("Agent service policy tests should not load @repo/agents.")
    })
    vi.doMock("@repo/api", () => {
      throw new Error("Agent service policy tests should not load @repo/api.")
    })

    const { shouldIncludeHarnessDevTools } = await import("./agent-service.js")

    expect(
      shouldIncludeHarnessDevTools({
        isDeploymentRuntime: false,
        nodeEnv: "development",
      })
    ).toBe(true)
    expect(
      shouldIncludeHarnessDevTools({
        isDeploymentRuntime: false,
        nodeEnv: "test",
      })
    ).toBe(true)
    expect(
      shouldIncludeHarnessDevTools({
        isDeploymentRuntime: false,
        nodeEnv: "production",
      })
    ).toBe(false)
    expect(
      shouldIncludeHarnessDevTools({
        isDeploymentRuntime: true,
        nodeEnv: "development",
      })
    ).toBe(false)
  })

  it("keeps the harness dev tool registry lazy while registering product tools", async () => {
    vi.resetModules()
    const modules = mockAgentServiceModules()
    const tools = mockProductToolModules()

    vi.doMock("@repo/tools/testing", () => {
      throw new Error("Harness dev tools should not load when disabled.")
    })

    const agentService = await import("./agent-service.js")

    await expect(agentService.createApiAgentsService()).resolves.toBeDefined()
    expect(tools.createToolsService).toHaveBeenCalledWith({
      packageName: "apps/api",
      tools: [tools.exportTool],
    })
    expect(modules.createAgentsService).toHaveBeenCalledWith({
      artifactLinks: modules.artifactLinks,
      tools: tools.toolsService,
    })
    expect(modules.createAgentsApiService).toHaveBeenCalledTimes(1)
  })

  it("creates an agents API service with the harness dev tool registry enabled", async () => {
    const modules = mockAgentServiceModules()
    const tools = mockProductToolModules()
    const harnessTool = { kind: "harness-dev-tool" }
    const createHarnessDevTools = vi.fn<() => readonly unknown[]>(() => [harnessTool])

    vi.doMock("@repo/tools/testing", () => ({
      createHarnessDevTools,
    }))

    const { createApiAgentsService } = await import("./agent-service.js")

    await expect(createApiAgentsService({ includeHarnessDevTools: true })).resolves.toBeDefined()
    expect(createHarnessDevTools).toHaveBeenCalledTimes(1)
    expect(tools.createToolsService).toHaveBeenCalledWith({
      packageName: "apps/api",
      tools: [tools.exportTool, harnessTool],
    })
    expect(modules.createAgentsService).toHaveBeenCalledWith({
      artifactLinks: modules.artifactLinks,
      tools: tools.toolsService,
    })
    expect(modules.createAgentsApiService).toHaveBeenCalledTimes(1)
  })
})

type MockAgentsServiceOptions = {
  readonly artifactLinks?: unknown
  readonly tools?: unknown
}

type MockAgentsApiServiceOptions = {
  readonly agents: unknown
}

function mockAgentServiceModules() {
  const artifactLinks = { kind: "artifact-links" }
  const createApiAgentArtifactLinkValidator = vi.fn<() => typeof artifactLinks>(() => artifactLinks)
  const createAgentsService = vi.fn<
    (options?: MockAgentsServiceOptions) => {
      readonly kind: string
      readonly tools?: unknown
    }
  >((options: MockAgentsServiceOptions = {}) => ({
    kind: "agents-service",
    tools: options.tools,
  }))
  const createAgentsApiService = vi.fn<
    (options: MockAgentsApiServiceOptions) => {
      readonly agents: unknown
      readonly kind: string
    }
  >((options: MockAgentsApiServiceOptions) => ({
    agents: options.agents,
    kind: "agents-api-service",
  }))

  vi.doMock("@repo/agents", () => ({
    createAgentsService,
  }))
  vi.doMock("@repo/api", () => ({
    createAgentsApiService,
  }))
  vi.doMock("./agent-artifact-links.js", () => ({
    createApiAgentArtifactLinkValidator,
  }))

  return {
    artifactLinks,
    createApiAgentArtifactLinkValidator,
    createAgentsApiService,
    createAgentsService,
  }
}

function mockProductToolModules() {
  const exportService = { kind: "exports-service" }
  const exportTool = { kind: "exports-tool" }
  const toolsService = { kind: "tools-service" }
  const createExportsService = vi.fn<() => typeof exportService>(() => exportService)
  const createRegisteredMarkdownExportTool = vi.fn<
    (service: typeof exportService) => typeof exportTool
  >(() => exportTool)
  const createToolsService = vi.fn<(input: unknown) => typeof toolsService>(() => toolsService)

  vi.doMock("@repo/exports", () => ({
    createRegisteredMarkdownExportTool,
  }))
  vi.doMock("./export-service.js", () => ({
    createApiExportsCoreService: createExportsService,
  }))
  vi.doMock("@repo/tools", () => ({
    createToolsService,
  }))

  return {
    createExportsService,
    createRegisteredMarkdownExportTool,
    createToolsService,
    exportTool,
    toolsService,
  }
}
