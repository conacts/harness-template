import { afterEach, describe, expect, it, vi } from "vitest"

import { createE2eChildProcessEnv } from "./env"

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
})
