import { organization, workspace } from "@repo/db/schema"
import { buildOrganization, buildWorkspace, cleanupTestDatabaseResources } from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"
import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import {
  createDrizzleWorkspaceRepository,
  type CreateWorkspaceRecordInput,
  type WorkspaceRepository,
} from "./repository.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule
let repository: WorkspaceRepository

const createdOrganizationIds: string[] = []
const createdWorkspaceIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")
  repository = createDrizzleWorkspaceRepository(dbClient.db)

  await dbClient.pool.query("select 1")
})

afterEach(async () => {
  await cleanupTestDatabaseResources(dbClient.pool, {
    organizationIds: createdOrganizationIds,
    workspaceIds: createdWorkspaceIds,
  })

  createdOrganizationIds.length = 0
  createdWorkspaceIds.length = 0
})

describe("Drizzle workspace repository", () => {
  it("persists workspaces while enforcing organization scoping", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const primaryOrganization = buildOrganization({
      id: `org_workspace_repo_${runId}_primary`,
      slug: `workspace-repo-${runId}-primary`,
    })
    const otherOrganization = buildOrganization({
      id: `org_workspace_repo_${runId}_other`,
      slug: `workspace-repo-${runId}-other`,
    })

    createdOrganizationIds.push(primaryOrganization.id, otherOrganization.id)

    await dbClient.db.insert(organization).values([primaryOrganization, otherOrganization])

    const primaryWorkspace = createWorkspaceInput(primaryOrganization.id, {
      description: "Initial description.",
      id: `workspace_repo_${runId}_primary`,
      name: "Repository Primary",
      slug: `repo-primary-${runId}`,
    })
    const otherWorkspace = createWorkspaceInput(otherOrganization.id, {
      id: `workspace_repo_${runId}_other`,
      name: "Repository Other",
      slug: `repo-other-${runId}`,
    })
    const primarySiblingWorkspace = createWorkspaceInput(primaryOrganization.id, {
      id: `workspace_repo_${runId}_primary_sibling`,
      name: "Repository Primary Sibling",
      slug: `repo-primary-sibling-${runId}`,
    })

    createdWorkspaceIds.push(primaryWorkspace.id, otherWorkspace.id, primarySiblingWorkspace.id)

    await expect(
      Effect.runPromise(repository.createWorkspaceEffect(primaryWorkspace))
    ).resolves.toMatchObject({
      description: "Initial description.",
      id: primaryWorkspace.id,
      organizationId: primaryOrganization.id,
      slug: primaryWorkspace.slug,
    })
    await Effect.runPromise(repository.createWorkspaceEffect(otherWorkspace))
    await Effect.runPromise(repository.createWorkspaceEffect(primarySiblingWorkspace))

    await expect(
      Effect.runPromise(
        repository.createWorkspaceEffect(
          createWorkspaceInput(primaryOrganization.id, {
            id: `workspace_repo_${runId}_duplicate`,
            slug: primaryWorkspace.slug,
          })
        )
      )
    ).rejects.toMatchObject({
      _tag: "WorkspaceSlugConflictError",
      organizationId: primaryOrganization.id,
      slug: primaryWorkspace.slug,
    })

    await expect(
      Effect.runPromise(
        repository.findWorkspaceByIdEffect({
          organizationId: otherOrganization.id,
          workspaceId: primaryWorkspace.id,
        })
      )
    ).resolves.toBeNull()

    const visibleWorkspaces = await Effect.runPromise(
      repository.listWorkspacesEffect({
        organizationId: primaryOrganization.id,
      })
    )

    expect(visibleWorkspaces.map((workspaceRecord) => workspaceRecord.id)).toContain(
      primaryWorkspace.id
    )
    expect(visibleWorkspaces.map((workspaceRecord) => workspaceRecord.id)).not.toContain(
      otherWorkspace.id
    )

    await expect(
      Effect.runPromise(
        repository.updateWorkspaceEffect({
          organizationId: primaryOrganization.id,
          workspaceId: primaryWorkspace.id,
          values: {
            description: null,
            name: "Repository Primary Updated",
            slug: `repo-primary-updated-${runId}`,
          },
        })
      )
    ).resolves.toMatchObject({
      description: null,
      id: primaryWorkspace.id,
      name: "Repository Primary Updated",
      organizationId: primaryOrganization.id,
      slug: `repo-primary-updated-${runId}`,
    })

    await expect(
      Effect.runPromise(
        repository.updateWorkspaceEffect({
          organizationId: primaryOrganization.id,
          workspaceId: primaryWorkspace.id,
          values: {
            slug: primarySiblingWorkspace.slug,
          },
        })
      )
    ).rejects.toMatchObject({
      _tag: "WorkspaceSlugConflictError",
      organizationId: primaryOrganization.id,
      slug: primarySiblingWorkspace.slug,
    })

    await expect(
      Effect.runPromise(
        repository.updateWorkspaceEffect({
          organizationId: otherOrganization.id,
          workspaceId: primaryWorkspace.id,
          values: {
            name: "Wrong Organization Update",
          },
        })
      )
    ).resolves.toBeNull()

    await expect(
      Effect.runPromise(
        repository.deleteWorkspaceEffect({
          organizationId: otherOrganization.id,
          workspaceId: primaryWorkspace.id,
        })
      )
    ).resolves.toBe(false)

    await expect(
      Effect.runPromise(
        repository.deleteWorkspaceEffect({
          organizationId: primaryOrganization.id,
          workspaceId: primaryWorkspace.id,
        })
      )
    ).resolves.toBe(true)
    await expect(
      Effect.runPromise(
        repository.findWorkspaceByIdEffect({
          organizationId: primaryOrganization.id,
          workspaceId: primaryWorkspace.id,
        })
      )
    ).resolves.toBeNull()
  })

  it("returns the organization total with only its three most recent workspaces", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const primaryOrganization = buildOrganization({
      id: `org_workspace_summary_${runId}_primary`,
      slug: `workspace-summary-${runId}-primary`,
    })
    const otherOrganization = buildOrganization({
      id: `org_workspace_summary_${runId}_other`,
      slug: `workspace-summary-${runId}-other`,
    })
    const primaryWorkspaces = [
      buildWorkspace({
        createdAt: new Date("2026-07-20T00:00:00.000Z"),
        id: `workspace_summary_${runId}_1`,
        organizationId: primaryOrganization.id,
        slug: `summary-${runId}-1`,
      }),
      buildWorkspace({
        createdAt: new Date("2026-07-20T01:00:00.000Z"),
        id: `workspace_summary_${runId}_2`,
        organizationId: primaryOrganization.id,
        slug: `summary-${runId}-2`,
      }),
      buildWorkspace({
        createdAt: new Date("2026-07-20T02:00:00.000Z"),
        id: `workspace_summary_${runId}_3`,
        organizationId: primaryOrganization.id,
        slug: `summary-${runId}-3`,
      }),
      buildWorkspace({
        createdAt: new Date("2026-07-20T02:00:00.000Z"),
        id: `workspace_summary_${runId}_4`,
        organizationId: primaryOrganization.id,
        slug: `summary-${runId}-4`,
      }),
    ]
    const otherWorkspace = buildWorkspace({
      createdAt: new Date("2026-07-20T04:00:00.000Z"),
      id: `workspace_summary_${runId}_other`,
      organizationId: otherOrganization.id,
      slug: `summary-${runId}-other`,
    })

    createdOrganizationIds.push(primaryOrganization.id, otherOrganization.id)
    createdWorkspaceIds.push(...primaryWorkspaces.map(({ id }) => id), otherWorkspace.id)

    await dbClient.db.insert(organization).values([primaryOrganization, otherOrganization])
    await dbClient.db.insert(workspace).values([...primaryWorkspaces, otherWorkspace])

    const summary = await Effect.runPromise(
      repository.getWorkspaceSummaryEffect({ organizationId: primaryOrganization.id })
    )
    const listed = await Effect.runPromise(
      repository.listWorkspacesEffect({ organizationId: primaryOrganization.id })
    )

    expect(summary.total).toBe(4)
    expect(summary.workspaces.map(({ id }) => id)).toEqual([
      `workspace_summary_${runId}_4`,
      `workspace_summary_${runId}_3`,
      `workspace_summary_${runId}_2`,
    ])
    expect(listed.map(({ id }) => id)).toEqual([
      `workspace_summary_${runId}_4`,
      `workspace_summary_${runId}_3`,
      `workspace_summary_${runId}_2`,
      `workspace_summary_${runId}_1`,
    ])
    expect(summary.workspaces.map(({ id }) => id)).not.toContain(otherWorkspace.id)
  })
})

function createWorkspaceInput(
  organizationId: string,
  overrides: Omit<Partial<CreateWorkspaceRecordInput>, "organizationId"> = {}
): CreateWorkspaceRecordInput {
  const fallbackId = crypto.randomUUID().slice(0, 8)

  return {
    description: null,
    id: `workspace_repo_${fallbackId}`,
    name: `Repository Workspace ${fallbackId}`,
    organizationId,
    slug: `repository-workspace-${fallbackId}`,
    ...overrides,
  }
}
