import type { ApiActorContext } from "@repo/auth"
import { describe, expect, it } from "vitest"

import { ApiError } from "../../errors.js"

import type {
  CreateProjectRecordInput,
  ProjectRecord,
  ProjectRepository,
  UpdateProjectRecordInput,
} from "./repository.js"
import { createProjectsService } from "./service.js"

const now = new Date("2026-05-19T00:00:00.000Z")

const organizationActor = {
  actorType: "api_key",
  apiKeyId: "key_123",
  configId: "org_test",
  environment: "test",
  organizationId: "org_123",
  permissions: {
    organization: ["read", "write"],
  },
} satisfies ApiActorContext

const userActor = {
  ...organizationActor,
  configId: "user_dev",
  environment: "dev",
  organizationId: null,
} satisfies ApiActorContext

describe("projects service", () => {
  it("creates projects for the current organization", async () => {
    const { calls, repository } = createInMemoryProjectRepository()
    const service = createProjectsService({
      getRepository: () => repository,
    })

    const project = await service.createProject(organizationActor, {
      name: "Control Plane",
      organizationId: "org_123",
      slug: "control-plane",
    })

    expect(calls.createProject).toHaveLength(1)
    expect(calls.createProject[0]).toEqual({
      description: null,
      id: expect.stringMatching(/^project_/),
      name: "Control Plane",
      organizationId: "org_123",
      slug: "control-plane",
    })
    expect(project).toEqual({
      createdAt: now.toISOString(),
      description: null,
      id: calls.createProject[0]?.id,
      name: "Control Plane",
      organizationId: "org_123",
      slug: "control-plane",
      updatedAt: now.toISOString(),
    })
  })

  it("lists only projects visible to the organization actor", async () => {
    const { repository } = createInMemoryProjectRepository([
      projectRecord({
        id: "project_1",
        organizationId: "org_123",
      }),
      projectRecord({
        id: "project_2",
        organizationId: "org_other",
      }),
    ])
    const service = createProjectsService({
      getRepository: () => repository,
    })

    const result = await service.listProjects(organizationActor, {})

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
      projectRecord({
        id: "project_1",
        organizationId: "org_123",
      }),
    ])
    const service = createProjectsService({
      getRepository: () => repository,
    })

    await expect(
      service.updateProject(organizationActor, {
        projectId: "project_1",
        values: {
          description: "Updated description.",
          name: "Updated Project",
        },
      })
    ).resolves.toEqual({
      createdAt: now.toISOString(),
      description: "Updated description.",
      id: "project_1",
      name: "Updated Project",
      organizationId: "org_123",
      slug: "control-plane",
      updatedAt: now.toISOString(),
    })

    await expect(
      service.deleteProject(organizationActor, {
        projectId: "project_1",
      })
    ).resolves.toEqual({
      deleted: true,
      projectId: "project_1",
    })
  })

  it("rejects empty project updates before persistence", async () => {
    const { calls, repository } = createInMemoryProjectRepository([
      projectRecord({
        id: "project_1",
        organizationId: "org_123",
      }),
    ])
    const service = createProjectsService({
      getRepository: () => repository,
    })

    await expectApiError(
      service.updateProject(organizationActor, {
        projectId: "project_1",
        values: {},
      }),
      400,
      "PROJECT_UPDATE_EMPTY"
    )
    expect(calls.updateProject).toHaveLength(0)
  })

  it("fails closed for cross-organization access", async () => {
    const { calls, repository } = createInMemoryProjectRepository()
    const service = createProjectsService({
      getRepository: () => repository,
    })

    await expectApiError(
      service.createProject(organizationActor, {
        name: "Control Plane",
        organizationId: "org_other",
        slug: "control-plane",
      }),
      403,
      "PROJECT_ORGANIZATION_FORBIDDEN"
    )
    await expectApiError(
      service.listProjects(organizationActor, {
        organizationId: "org_other",
      }),
      403,
      "PROJECT_ORGANIZATION_FORBIDDEN"
    )
    await expectApiError(
      service.getProject(userActor, {
        projectId: "project_1",
      }),
      403,
      "PROJECT_ORGANIZATION_REQUIRED"
    )
    expect(calls.createProject).toHaveLength(0)
  })

  it("returns not found when a project is outside the actor organization", async () => {
    const { repository } = createInMemoryProjectRepository([
      projectRecord({
        id: "project_1",
        organizationId: "org_other",
      }),
    ])
    const service = createProjectsService({
      getRepository: () => repository,
    })

    await expectApiError(
      service.getProject(organizationActor, {
        projectId: "project_1",
      }),
      404,
      "PROJECT_NOT_FOUND"
    )
    await expectApiError(
      service.updateProject(organizationActor, {
        projectId: "project_1",
        values: {
          name: "Updated Project",
        },
      }),
      404,
      "PROJECT_NOT_FOUND"
    )
    await expectApiError(
      service.deleteProject(organizationActor, {
        projectId: "project_1",
      }),
      404,
      "PROJECT_NOT_FOUND"
    )
  })
})

function createInMemoryProjectRepository(records: ProjectRecord[] = []) {
  let projects = [...records]
  const calls: {
    createProject: CreateProjectRecordInput[]
    updateProject: Array<{
      projectId: string
      values: UpdateProjectRecordInput
    }>
  } = {
    createProject: [],
    updateProject: [],
  }
  const repository: ProjectRepository = {
    async createProject(input) {
      calls.createProject.push(input)
      const record = projectRecord({
        ...input,
        description: input.description ?? null,
      })

      projects = [record, ...projects]

      return record
    },
    async deleteProject(input) {
      const before = projects.length

      projects = projects.filter(
        (project) =>
          project.id !== input.projectId || project.organizationId !== input.organizationId
      )

      return projects.length !== before
    },
    async findProjectById(input) {
      return (
        projects.find(
          (project) =>
            project.id === input.projectId && project.organizationId === input.organizationId
        ) ?? null
      )
    },
    async listProjects(input) {
      return projects.filter((project) => project.organizationId === input.organizationId)
    },
    async updateProject(input) {
      calls.updateProject.push({
        projectId: input.projectId,
        values: input.values,
      })
      const index = projects.findIndex(
        (project) =>
          project.id === input.projectId && project.organizationId === input.organizationId
      )

      if (index === -1) {
        return null
      }

      const currentProject = projects[index]

      if (!currentProject) {
        return null
      }

      const updatedProject = projectRecord({
        ...currentProject,
        ...input.values,
        description: input.values.description ?? currentProject.description,
      })

      projects = [...projects.slice(0, index), updatedProject, ...projects.slice(index + 1)]

      return updatedProject
    },
  }

  return {
    calls,
    repository,
  }
}

function projectRecord(overrides: Partial<ProjectRecord> = {}): ProjectRecord {
  return {
    createdAt: now,
    description: null,
    id: "project_123",
    name: "Control Plane",
    organizationId: "org_123",
    slug: "control-plane",
    updatedAt: now,
    ...overrides,
  }
}

async function expectApiError(
  promise: Promise<unknown>,
  status: number,
  code: string
): Promise<void> {
  await expect(promise).rejects.toBeInstanceOf(ApiError)
  await expect(promise).rejects.toMatchObject({
    code,
    status,
  })
}
