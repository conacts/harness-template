import { Result } from "better-result"
import { describe, expect, it } from "vitest"

import { createProjectsService, type ProjectServiceResult } from "./service.js"
import type { ProjectServiceError } from "./errors.js"
import {
  buildProjectActorContext,
  buildProjectRecord,
  buildProjectUserActorContext,
  createInMemoryProjectRepository,
  projectRecordTimestamp,
} from "./testing/index.js"

const now = projectRecordTimestamp

const organizationActor = buildProjectActorContext()
const userActor = buildProjectUserActorContext()

describe("projects service", () => {
  it("creates projects for the current organization", async () => {
    const { calls, repository } = createInMemoryProjectRepository()
    const service = createProjectsService({
      getRepository: () => repository,
    })

    const project = unwrapProjectResult(
      await service.createProject(organizationActor, {
        name: "Control Plane",
        organizationId: "org_123",
        slug: "control-plane",
      })
    )

    expect(project).toEqual({
      createdAt: now.toISOString(),
      description: null,
      id: calls.createProject[0]?.id,
      name: "Control Plane",
      organizationId: "org_123",
      slug: "control-plane",
      updatedAt: now.toISOString(),
    })
    expect(calls.createProject).toHaveLength(1)
    expect(calls.createProject[0]).toEqual({
      description: null,
      id: expect.stringMatching(/^project_/),
      name: "Control Plane",
      organizationId: "org_123",
      slug: "control-plane",
    })
    expect(project.updatedAt).toBe(now.toISOString())
  })

  it("lists only projects visible to the organization actor", async () => {
    const { repository } = createInMemoryProjectRepository([
      buildProjectRecord({
        id: "project_1",
        organizationId: "org_123",
      }),
      buildProjectRecord({
        id: "project_2",
        organizationId: "org_other",
      }),
    ])
    const service = createProjectsService({
      getRepository: () => repository,
    })

    const result = unwrapProjectResult(await service.listProjects(organizationActor, {}))

    expect(result).toEqual({
      projects: [
        {
          createdAt: now.toISOString(),
          description: null,
          id: "project_1",
          name: "Control Plane",
          organizationId: "org_123",
          slug: "control-plane",
          updatedAt: now.toISOString(),
        },
      ],
      total: 1,
    })
  })

  it("updates and deletes projects inside the actor organization", async () => {
    const { repository } = createInMemoryProjectRepository([
      buildProjectRecord({
        id: "project_1",
        organizationId: "org_123",
      }),
    ])
    const service = createProjectsService({
      getRepository: () => repository,
    })

    expect(
      unwrapProjectResult(
        await service.updateProject(organizationActor, {
          projectId: "project_1",
          values: {
            description: "Updated description.",
            name: "Updated Project",
          },
        })
      )
    ).toEqual({
      createdAt: now.toISOString(),
      description: "Updated description.",
      id: "project_1",
      name: "Updated Project",
      organizationId: "org_123",
      slug: "control-plane",
      updatedAt: now.toISOString(),
    })

    expect(
      unwrapProjectResult(
        await service.deleteProject(organizationActor, {
          projectId: "project_1",
        })
      )
    ).toEqual({
      deleted: true,
      projectId: "project_1",
    })
  })

  it("rejects empty project updates before persistence", async () => {
    const { calls, repository } = createInMemoryProjectRepository([
      buildProjectRecord({
        id: "project_1",
        organizationId: "org_123",
      }),
    ])
    const service = createProjectsService({
      getRepository: () => repository,
    })

    await expectProjectError(
      service.updateProject(organizationActor, {
        projectId: "project_1",
        values: {},
      }),
      "ProjectUpdateEmptyError"
    )
    expect(calls.updateProject).toHaveLength(0)
  })

  it("fails closed for cross-organization access", async () => {
    const { calls, repository } = createInMemoryProjectRepository()
    const service = createProjectsService({
      getRepository: () => repository,
    })

    await expectProjectError(
      service.createProject(organizationActor, {
        name: "Control Plane",
        organizationId: "org_other",
        slug: "control-plane",
      }),
      "ProjectOrganizationForbiddenError"
    )
    await expectProjectError(
      service.listProjects(organizationActor, {
        organizationId: "org_other",
      }),
      "ProjectOrganizationForbiddenError"
    )
    await expectProjectError(
      service.getProject(userActor, {
        projectId: "project_1",
      }),
      "ProjectOrganizationRequiredError"
    )
    expect(calls.createProject).toHaveLength(0)
  })

  it("returns not found when a project is outside the actor organization", async () => {
    const { repository } = createInMemoryProjectRepository([
      buildProjectRecord({
        id: "project_1",
        organizationId: "org_other",
      }),
    ])
    const service = createProjectsService({
      getRepository: () => repository,
    })

    await expectProjectError(
      service.getProject(organizationActor, {
        projectId: "project_1",
      }),
      "ProjectNotFoundError"
    )
    await expectProjectError(
      service.updateProject(organizationActor, {
        projectId: "project_1",
        values: {
          name: "Updated Project",
        },
      }),
      "ProjectNotFoundError"
    )
    await expectProjectError(
      service.deleteProject(organizationActor, {
        projectId: "project_1",
      }),
      "ProjectNotFoundError"
    )
  })
})

function unwrapProjectResult<T>(result: ProjectServiceResult<T>): T {
  expect(Result.isOk(result)).toBe(true)

  if (!Result.isOk(result)) {
    throw result.error
  }

  return result.value
}

async function expectProjectError(
  promise: Promise<ProjectServiceResult<unknown>>,
  tag: ProjectServiceError["_tag"]
): Promise<void> {
  const result = await promise

  expect(Result.isError(result)).toBe(true)

  if (!Result.isError(result)) {
    throw new Error(`Expected project service to return ${tag}.`)
  }

  expect(result.error._tag).toBe(tag)
}
