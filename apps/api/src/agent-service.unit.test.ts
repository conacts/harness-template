import { afterEach, describe, expect, it, vi } from "vitest"

describe("API agent service", () => {
  afterEach(() => {
    vi.doUnmock("@repo/agents")
    vi.doUnmock("@repo/api")
    vi.doUnmock("@repo/tools/testing")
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

  it("keeps the harness dev tool registry lazy when disabled", async () => {
    vi.resetModules()
    const modules = mockAgentServiceModules()

    vi.doMock("@repo/tools/testing", () => {
      throw new Error("Harness dev tools should not load when disabled.")
    })

    const agentService = await import("./agent-service.js")

    await expect(agentService.createApiAgentsService()).resolves.toBeDefined()
    expect(modules.createAgentsService).toHaveBeenCalledWith({ tools: undefined })
    expect(modules.createAgentsApiService).toHaveBeenCalledTimes(1)
  })

  it("creates an agents API service with the harness dev tool registry enabled", async () => {
    const modules = mockAgentServiceModules()
    const tools = { kind: "harness-dev-tools" }
    const createHarnessDevToolsService = vi.fn<() => typeof tools>(() => tools)

    vi.doMock("@repo/tools/testing", () => ({
      createHarnessDevToolsService,
    }))

    const { createApiAgentsService } = await import("./agent-service.js")

    await expect(createApiAgentsService({ includeHarnessDevTools: true })).resolves.toBeDefined()
    expect(createHarnessDevToolsService).toHaveBeenCalledTimes(1)
    expect(modules.createAgentsService).toHaveBeenCalledWith({ tools })
    expect(modules.createAgentsApiService).toHaveBeenCalledTimes(1)
  })
})

type MockAgentsServiceOptions = {
  readonly tools?: unknown
}

type MockAgentsApiServiceOptions = {
  readonly agents: unknown
}

function mockAgentServiceModules() {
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

  return {
    createAgentsApiService,
    createAgentsService,
  }
}
