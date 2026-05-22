import { afterEach, describe, expect, it, vi } from "vitest"

describe("API agent service", () => {
  afterEach(() => {
    vi.doUnmock("@repo/tools/testing")
    vi.resetModules()
  })

  it("enables harness dev tools only outside deployments and production mode", async () => {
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
    vi.doMock("@repo/tools/testing", () => {
      throw new Error("Harness dev tools should not load when disabled.")
    })

    const agentService = await import("./agent-service.js")

    await expect(agentService.createApiAgentsService()).resolves.toBeDefined()
  })

  it("creates an agents API service with the harness dev tool registry enabled", async () => {
    const { createApiAgentsService } = await import("./agent-service.js")

    await expect(createApiAgentsService({ includeHarnessDevTools: true })).resolves.toBeDefined()
  })
})
