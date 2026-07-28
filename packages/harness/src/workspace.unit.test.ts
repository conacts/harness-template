import { describe, expect, it } from "vitest"

import {
  resolveResourceWorkspaceSlug,
  resolveWorkspaceIdentity,
  resolveWorkspaceSlug,
  slugify,
} from "./workspace.js"

describe("slugify", () => {
  it("normalizes branch-safe resource slugs", () => {
    expect(slugify("Codex/Add Harness Runtime")).toBe("codex-add-harness-runtime")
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

describe("resolveWorkspaceIdentity", () => {
  it("distinguishes same-named checkouts by canonical realpath", () => {
    const first = resolveWorkspaceIdentity({
      canonicalRepoRoot: "/worktrees/one/harness-template",
      cwdBasename: "harness-template",
      cwdParentBasename: "worktrees",
      projectName: "harness-template",
    })
    const second = resolveWorkspaceIdentity({
      canonicalRepoRoot: "/worktrees/two/harness-template",
      cwdBasename: "harness-template",
      cwdParentBasename: "worktrees",
      projectName: "harness-template",
    })

    expect(first.source).toBe("implicit")
    expect(second.source).toBe("implicit")
    expect(first.slug).toMatch(/^harness-template-[a-f0-9]{8}$/)
    expect(second.slug).toMatch(/^harness-template-[a-f0-9]{8}$/)
    expect(first.slug).not.toBe(second.slug)
  })

  it("returns the same implicit identity for the same canonical checkout", () => {
    const options = {
      canonicalRepoRoot: "/canonical/harness-template",
      cwdBasename: "harness-template",
      cwdParentBasename: "canonical",
      projectName: "harness-template",
    }

    expect(resolveWorkspaceIdentity(options)).toEqual(resolveWorkspaceIdentity(options))
  })

  it("keeps implicit identity stable when project metadata changes", () => {
    const options = {
      canonicalRepoRoot: "/canonical/harness-template",
      cwdBasename: "harness-template",
      cwdParentBasename: "canonical",
    }

    expect(resolveWorkspaceIdentity({ ...options, projectName: "before" })).toEqual(
      resolveWorkspaceIdentity({ ...options, projectName: "after" })
    )
  })

  it("keeps explicit overrides readable for registry ownership checks", () => {
    expect(
      resolveWorkspaceIdentity({
        canonicalRepoRoot: "/worktrees/one/harness-template",
        cwdBasename: "harness-template",
        cwdParentBasename: "worktrees",
        override: "Shared Agent",
        projectName: "harness-template",
      })
    ).toEqual({
      slug: "shared-agent",
      source: "explicit",
    })
  })

  it("keeps long implicit identities within one DNS label", () => {
    const identity = resolveWorkspaceIdentity({
      canonicalRepoRoot: "/worktrees/one/harness-template",
      cwdBasename: "a".repeat(100),
      cwdParentBasename: "worktrees",
      projectName: "harness-template",
    })

    expect(identity.slug.length).toBeLessThanOrEqual(63)
    expect(identity.slug).toMatch(/-[a-f0-9]{8}$/)
  })
})

describe("resolveResourceWorkspaceSlug", () => {
  it("isolates shared resources for OS users while retaining the readable workspace prefix", () => {
    const alice = resolveResourceWorkspaceSlug({
      userName: "alice",
      workspaceSlug: "shared-agent",
    })
    const bob = resolveResourceWorkspaceSlug({
      userName: "bob",
      workspaceSlug: "shared-agent",
    })

    expect(alice).toMatch(/^shared-agent-[a-f0-9]{8}$/)
    expect(bob).toMatch(/^shared-agent-[a-f0-9]{8}$/)
    expect(alice).not.toBe(bob)
  })

  it("keeps user-scoped resource identities within one DNS label", () => {
    const resourceSlug = resolveResourceWorkspaceSlug({
      userName: "alice",
      workspaceSlug: "a".repeat(100),
    })

    expect(resourceSlug.length).toBeLessThanOrEqual(63)
    expect(resourceSlug).toMatch(/-[a-f0-9]{8}$/)
  })

  it("preserves the full implicit workspace identity when adding the user namespace truncates it", () => {
    const firstWorkspace = resolveWorkspaceIdentity({
      canonicalRepoRoot: "/worktrees/one/project",
      cwdBasename: "a".repeat(100),
      cwdParentBasename: "worktrees",
    })
    const secondWorkspace = resolveWorkspaceIdentity({
      canonicalRepoRoot: "/worktrees/two/project",
      cwdBasename: "a".repeat(100),
      cwdParentBasename: "worktrees",
    })
    const firstResource = resolveResourceWorkspaceSlug({
      userName: "alice",
      workspaceSlug: firstWorkspace.slug,
    })
    const secondResource = resolveResourceWorkspaceSlug({
      userName: "alice",
      workspaceSlug: secondWorkspace.slug,
    })

    expect(firstWorkspace.slug.slice(0, 54)).toBe(secondWorkspace.slug.slice(0, 54))
    expect(firstResource.length).toBeLessThanOrEqual(63)
    expect(firstResource).toMatch(/^a{45}-[a-f0-9]{8}-[a-f0-9]{8}$/)
    expect(secondResource).toMatch(/^a{45}-[a-f0-9]{8}-[a-f0-9]{8}$/)
    expect(firstResource).not.toBe(secondResource)
  })
})
