import { afterEach, describe, expect, it, vi } from "vitest"

describe("API agent service", () => {
  afterEach(() => {
    vi.doUnmock("@repo/agent-runtime-tools")
    vi.doUnmock("@repo/agents")
    vi.doUnmock("@repo/api")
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

  it("creates an agents API service with shared product tools", async () => {
    vi.resetModules()
    const modules = mockAgentServiceModules()
    const tools = mockAgentRuntimeToolsModule()

    const agentService = await import("./agent-service.js")

    await expect(agentService.createApiAgentsService()).resolves.toBeDefined()
    expect(tools.createAgentRuntimeToolsService).toHaveBeenCalledWith({
      includeHarnessDevTools: false,
      packageName: "apps/api",
    })
    expect(modules.createAgentsService).toHaveBeenCalledWith({ tools: tools.toolsService })
    expect(modules.createAgentsApiService).toHaveBeenCalledTimes(1)
  })

  it("creates an agents API service with the harness dev tool registry enabled", async () => {
    const modules = mockAgentServiceModules()
    const tools = mockAgentRuntimeToolsModule()

    const { createApiAgentsService } = await import("./agent-service.js")

    await expect(createApiAgentsService({ includeHarnessDevTools: true })).resolves.toBeDefined()
    expect(tools.createAgentRuntimeToolsService).toHaveBeenCalledWith({
      includeHarnessDevTools: true,
      packageName: "apps/api",
    })
    expect(modules.createAgentsService).toHaveBeenCalledWith({ tools: tools.toolsService })
    expect(modules.createAgentsApiService).toHaveBeenCalledTimes(1)
  })

  it("wires the internal agent runtime dispatcher when configured", async () => {
    const modules = mockAgentServiceModules()
    const tools = mockAgentRuntimeToolsModule()

    const { createApiAgentsService } = await import("./agent-service.js")

    await expect(
      createApiAgentsService({
        agentRuntime: {
          serviceToken: "0".repeat(40),
          url: "https://ai.example.com",
        },
      })
    ).resolves.toBeDefined()
    expect(modules.createAgentRunDispatchClient).toHaveBeenCalledWith({
      baseUrl: "https://ai.example.com",
      serviceToken: "0".repeat(40),
    })
    expect(modules.createAgentsApiService).toHaveBeenCalledWith({
      agents: {
        kind: "agents-service",
        tools: tools.toolsService,
      },
      runtimeDispatcher: modules.runtimeDispatcher,
    })
  })
})

type MockAgentsServiceOptions = {
  readonly tools?: unknown
}

type MockAgentsApiServiceOptions = {
  readonly agents: unknown
  readonly runtimeDispatcher?: unknown
}

function mockAgentServiceModules() {
  const runtimeDispatcher = { kind: "runtime-dispatcher" }
  const createAgentRunDispatchClient = vi.fn<(options: unknown) => typeof runtimeDispatcher>(
    () => runtimeDispatcher
  )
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
    createAgentRunDispatchClient,
    createAgentsApiService,
  }))

  return {
    createAgentRunDispatchClient,
    createAgentsApiService,
    createAgentsService,
    runtimeDispatcher,
  }
}

function mockAgentRuntimeToolsModule() {
  const toolsService = { kind: "tools-service" }
  const createAgentRuntimeToolsService = vi.fn<(input: unknown) => Promise<typeof toolsService>>(
    () => Promise.resolve(toolsService)
  )

  vi.doMock("@repo/agent-runtime-tools", () => ({
    createAgentRuntimeToolsService,
  }))

  return {
    createAgentRuntimeToolsService,
    toolsService,
  }
}
