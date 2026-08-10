import { afterEach, describe, expect, it, vi } from "vitest"

import { createE2eChildProcessEnv, readE2eRunnerEnvironment } from "./env"

describe("e2e child process environment", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("preserves an explicit harness workspace for nested harness commands", () => {
    vi.stubEnv("HARNESS_WORKSPACE", "explicit-e2e-workspace")

    expect(createE2eChildProcessEnv().HARNESS_WORKSPACE).toBe("explicit-e2e-workspace")
  })

  it("lets a command-specific workspace override the inherited value", () => {
    vi.stubEnv("HARNESS_WORKSPACE", "outer-e2e-workspace")

    expect(
      createE2eChildProcessEnv({ HARNESS_WORKSPACE: "command-e2e-workspace" }).HARNESS_WORKSPACE
    ).toBe("command-e2e-workspace")
  })

  it("exposes required runner values through the E2E environment boundary", () => {
    vi.stubEnv("HARNESS_API_URL", "https://api.e2e.localhost")
    vi.stubEnv("HARNESS_APP_URL", "https://app.e2e.localhost")

    expect(readE2eRunnerEnvironment()).toMatchObject({
      HARNESS_API_URL: "https://api.e2e.localhost",
      HARNESS_APP_URL: "https://app.e2e.localhost",
    })
  })
})
