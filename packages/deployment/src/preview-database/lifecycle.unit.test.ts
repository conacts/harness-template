import { describe, expect, it, vi } from "vitest"

import { createPreviewDatabaseLifecycle, previewDatabaseBranchName } from "./lifecycle.js"
import type {
  PreviewDatabaseBranch,
  PreviewDatabaseProvider,
  PreviewEnvironmentProvider,
  PullRequestProvider,
} from "./types.js"

const repository = "conacts/harness-template"
const revisionSha = "a".repeat(40)

const setup = (initialBranches: PreviewDatabaseBranch[] = []) => {
  const branches = [...initialBranches]
  const database: PreviewDatabaseProvider = {
    createBranch: vi.fn<PreviewDatabaseProvider["createBranch"]>(async (name) => {
      const branch = { createdAt: "2026-08-01T00:00:00Z", id: `id-${name}`, name }
      branches.push(branch)
      return branch
    }),
    deleteBranch: vi.fn<PreviewDatabaseProvider["deleteBranch"]>(async (id) => {
      const index = branches.findIndex((branch) => branch.id === id)
      if (index >= 0) {
        branches.splice(index, 1)
      }
    }),
    getConnectionUri: vi.fn<PreviewDatabaseProvider["getConnectionUri"]>(
      async () => "postgresql://secret@provider.invalid/database"
    ),
    listBranches: vi.fn<PreviewDatabaseProvider["listBranches"]>(async () => [...branches]),
  }
  const environment: PreviewEnvironmentProvider = {
    deleteVariable: vi.fn<PreviewEnvironmentProvider["deleteVariable"]>(async () => undefined),
    listVariables: vi.fn<PreviewEnvironmentProvider["listVariables"]>(async () => [
      { id: "database-url", key: "DATABASE_URL" },
      { id: "revision", key: "PREVIEW_DATABASE_REVISION_SHA" },
      { id: "unmanaged", key: "OTHER_VALUE" },
    ]),
    upsertVariable: vi.fn<PreviewEnvironmentProvider["upsertVariable"]>(async () => undefined),
  }
  const pullRequests: PullRequestProvider = {
    get: vi.fn<PullRequestProvider["get"]>(async () => ({
      gitBranch: "codex/har-200",
      open: true,
    })),
  }
  const lifecycle = createPreviewDatabaseLifecycle({
    database,
    environment,
    now: () => new Date("2026-08-01T12:00:00Z"),
    policy: { estimatedHourlyCostUsd: 0.1, maxActive: 2, maxHourlyCostUsd: 0.2, ttlHours: 24 },
    pullRequests,
    repository,
  })

  return { database, environment, lifecycle, pullRequests }
}

describe("preview database lifecycle", () => {
  it("uses a deterministic provider-safe branch name", () => {
    expect(previewDatabaseBranchName(repository, 200)).toMatch(
      /^codex-preview-[a-f\d]{12}-pr-200$/u
    )
    expect(previewDatabaseBranchName(repository, 200)).toBe(
      previewDatabaseBranchName(repository, 200)
    )
  })

  it("creates once and always refreshes the scoped URL and exact revision", async () => {
    const { database, environment, lifecycle } = setup()

    await lifecycle.provision({ gitBranch: "codex/har-200", pullRequestNumber: 200, revisionSha })
    await lifecycle.provision({ gitBranch: "codex/har-200", pullRequestNumber: 200, revisionSha })

    expect(database.createBranch).toHaveBeenCalledTimes(1)
    expect(environment.upsertVariable).toHaveBeenCalledWith({
      gitBranch: "codex/har-200",
      key: "DATABASE_URL",
      sensitive: true,
      value: "postgresql://secret@provider.invalid/database",
    })
    expect(environment.upsertVariable).toHaveBeenCalledWith({
      gitBranch: "codex/har-200",
      key: "PREVIEW_DATABASE_REVISION_SHA",
      sensitive: false,
      value: revisionSha,
    })
  })

  it("fails before creation when active or cost limits would be exceeded", async () => {
    const branch = (pullRequestNumber: number): PreviewDatabaseBranch => ({
      createdAt: "2026-08-01T00:00:00Z",
      id: String(pullRequestNumber),
      name: previewDatabaseBranchName(repository, pullRequestNumber),
    })
    const { database, lifecycle } = setup([branch(1), branch(2)])

    await expect(
      lifecycle.provision({ gitBranch: "codex/har-200", pullRequestNumber: 200, revisionSha })
    ).rejects.toMatchObject({ code: "preview_database_limit" })
    expect(database.createBranch).not.toHaveBeenCalled()
  })

  it("deletes only managed branch variables before the provider branch", async () => {
    const current = {
      createdAt: "2026-08-01T00:00:00Z",
      id: "branch-200",
      name: previewDatabaseBranchName(repository, 200),
    }
    const { database, environment, lifecycle } = setup([current])

    await lifecycle.cleanup({ gitBranch: "codex/har-200", pullRequestNumber: 200 })

    expect(environment.deleteVariable).toHaveBeenCalledTimes(2)
    expect(environment.deleteVariable).not.toHaveBeenCalledWith("unmanaged")
    expect(database.deleteBranch).toHaveBeenCalledWith("branch-200")
  })

  it("reconciles missed closes and TTL expiry while retaining fresh open previews", async () => {
    const old = {
      createdAt: "2026-07-01T00:00:00Z",
      id: "branch-199",
      name: previewDatabaseBranchName(repository, 199),
    }
    const fresh = {
      createdAt: "2026-08-01T00:00:00Z",
      id: "branch-200",
      name: previewDatabaseBranchName(repository, 200),
    }
    const { database, lifecycle, pullRequests } = setup([old, fresh])
    vi.mocked(pullRequests.get).mockImplementation(async (number) => ({
      gitBranch: `feature/pr-${number}`,
      open: number === 200,
    }))

    await expect(lifecycle.reconcile()).resolves.toEqual({
      deleted: [199],
      operation: "reconciled",
      retained: [200],
    })
    expect(database.deleteBranch).toHaveBeenCalledWith("branch-199")
  })

  it("rejects non-exact revisions before provider IO", async () => {
    const { database, lifecycle } = setup()
    await expect(
      lifecycle.provision({
        gitBranch: "codex/har-200",
        pullRequestNumber: 200,
        revisionSha: "main",
      })
    ).rejects.toMatchObject({ code: "invalid_revision" })
    expect(database.listBranches).not.toHaveBeenCalled()
  })
})
