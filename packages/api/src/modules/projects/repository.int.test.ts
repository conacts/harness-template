import { cleanupTestDatabaseResources, buildOrganization } from "@repo/db/testing"
import { organization } from "@repo/db/schema"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"
import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import {
  createDrizzleProjectRepository,
  type CreateProjectRecordInput,
  type ProjectRepository,
} from "./repository.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule
let repository: ProjectRepository

const createdOrganizationIds: string[] = []
const createdProjectIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")
  repository = createDrizzleProjectRepository(dbClient.db)

  await dbClient.pool.query("select 1")
})

afterEach(async () => {
  await cleanupTestDatabaseResources(dbClient.pool, {
    organizationIds: createdOrganizationIds,
    projectIds: createdProjectIds,
  })

  createdOrganizationIds.length = 0
  createdProjectIds.length = 0
})

describe("Drizzle project repository", () => {
  it("persists projects while enforcing organization scoping", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const primaryOrganization = buildOrganization({
      id: `org_project_repo_${runId}_primary`,
      slug: `project-repo-${runId}-primary`,
    })
    const otherOrganization = buildOrganization({
      id: `org_project_repo_${runId}_other`,
      slug: `project-repo-${runId}-other`,
    })

    createdOrganizationIds.push(primaryOrganization.id, otherOrganization.id)

    await dbClient.db.insert(organization).values([primaryOrganization, otherOrganization])

    const primaryProject = createProjectInput(primaryOrganization.id, {
      description: "Initial description.",
      id: `project_repo_${runId}_primary`,
      name: "Repository Primary",
      slug: `repo-primary-${runId}`,
    })
    const otherProject = createProjectInput(otherOrganization.id, {
      id: `project_repo_${runId}_other`,
      name: "Repository Other",
      slug: `repo-other-${runId}`,
    })

    createdProjectIds.push(primaryProject.id, otherProject.id)

    await expect(
      Effect.runPromise(repository.createProjectEffect(primaryProject))
    ).resolves.toMatchObject({
      description: "Initial description.",
      id: primaryProject.id,
      organizationId: primaryOrganization.id,
      slug: primaryProject.slug,
    })
    await Effect.runPromise(repository.createProjectEffect(otherProject))

    await expect(
      Effect.runPromise(
        repository.findProjectByIdEffect({
          organizationId: otherOrganization.id,
          projectId: primaryProject.id,
        })
      )
    ).resolves.toBeNull()

    const visibleProjects = await Effect.runPromise(
      repository.listProjectsEffect({
        organizationId: primaryOrganization.id,
      })
    )

    expect(visibleProjects.map((project) => project.id)).toContain(primaryProject.id)
    expect(visibleProjects.map((project) => project.id)).not.toContain(otherProject.id)

    await expect(
      Effect.runPromise(
        repository.updateProjectEffect({
          organizationId: primaryOrganization.id,
          projectId: primaryProject.id,
          values: {
            description: null,
            name: "Repository Primary Updated",
            slug: `repo-primary-updated-${runId}`,
          },
        })
      )
    ).resolves.toMatchObject({
      description: null,
      id: primaryProject.id,
      name: "Repository Primary Updated",
      organizationId: primaryOrganization.id,
      slug: `repo-primary-updated-${runId}`,
    })

    await expect(
      Effect.runPromise(
        repository.updateProjectEffect({
          organizationId: otherOrganization.id,
          projectId: primaryProject.id,
          values: {
            name: "Wrong Organization Update",
          },
        })
      )
    ).resolves.toBeNull()

    await expect(
      Effect.runPromise(
        repository.deleteProjectEffect({
          organizationId: otherOrganization.id,
          projectId: primaryProject.id,
        })
      )
    ).resolves.toBe(false)

    await expect(
      Effect.runPromise(
        repository.deleteProjectEffect({
          organizationId: primaryOrganization.id,
          projectId: primaryProject.id,
        })
      )
    ).resolves.toBe(true)
    await expect(
      Effect.runPromise(
        repository.findProjectByIdEffect({
          organizationId: primaryOrganization.id,
          projectId: primaryProject.id,
        })
      )
    ).resolves.toBeNull()
  })
})

function createProjectInput(
  organizationId: string,
  overrides: Omit<Partial<CreateProjectRecordInput>, "organizationId"> = {}
): CreateProjectRecordInput {
  const fallbackId = crypto.randomUUID().slice(0, 8)

  return {
    description: null,
    id: `project_repo_${fallbackId}`,
    name: `Repository Project ${fallbackId}`,
    organizationId,
    slug: `repository-project-${fallbackId}`,
    ...overrides,
  }
}
