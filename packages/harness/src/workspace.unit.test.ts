import { describe, expect, it } from "vitest"

import { resolveWorkspaceSlug, slugify } from "./workspace.js"

describe("slugify", () => {
  it("normalizes branch-safe resource slugs", () => {
    expect(slugify("Codex/Add Harness Runtime")).toBe(
      "codex-add-harness-runtime"
    )
  })

  it("falls back when the value has no usable characters", () => {
    expect(slugify("!@#$")).toBe("workspace")
  })
})

describe("resolveWorkspaceSlug", () => {
  it("prefers explicit overrides", () => {
    expect(
      resolveWorkspaceSlug({
        cwdBasename: "harness-template",
        cwdParentBasename: "junction",
        override: "agent-one",
        projectName: "harness-template",
      })
    ).toBe("agent-one")
  })

  it("uses the checkout basename when it differs from the project name", () => {
    expect(
      resolveWorkspaceSlug({
        cwdBasename: "harness-template-agent-one",
        cwdParentBasename: "junction",
        projectName: "harness-template",
      })
    ).toBe("harness-template-agent-one")
  })

  it("uses the parent path when the checkout basename is the project name", () => {
    expect(
      resolveWorkspaceSlug({
        cwdBasename: "harness-template",
        cwdParentBasename: "junction",
        projectName: "harness-template",
      })
    ).toBe("junction-harness-template")
  })
})
