import type { ApiActorContext } from "@repo/auth"

import { ApiError } from "../../errors.js"

import type {
  CreateProjectRecordInput,
  ProjectRecord,
  ProjectRepository,
  UpdateProjectRecordInput,
} from "./repository.js"
import { createDefaultProjectRepository } from "./repository.js"
import type {
  CreateProjectRequest,
  ProjectListQuery,
  ProjectResponse,
  UpdateProjectRequest,
} from "./schemas.js"

export type ProjectsService = {
  createProject: (
    actor: ApiActorContext,
    input: CreateProjectRequest
  ) => Promise<ProjectResponse>
  deleteProject: (
    actor: ApiActorContext,
    input: { projectId: string }
  ) => Promise<{ deleted: true; projectId: string }>
  getProject: (
    actor: ApiActorContext,
    input: { projectId: string }
  ) => Promise<ProjectResponse>
  listProjects: (
    actor: ApiActorContext,
    input: ProjectListQuery
  ) => Promise<{ projects: ProjectResponse[]; total: number }>
  updateProject: (
    actor: ApiActorContext,
    input: { projectId: string; values: UpdateProjectRequest }
  ) => Promise<ProjectResponse>
}

export type CreateProjectsServiceOptions = {
  getRepository?: () => Promise<ProjectRepository> | ProjectRepository
}

export function createProjectsService(
  options: CreateProjectsServiceOptions = {}
): ProjectsService {
  const getRepository = options.getRepository ?? createDefaultProjectRepository

  return {
    async createProject(actor, input) {
      assertOrganizationAccess(actor, input.organizationId)
      const repository = await getRepository()
      const record = await repository.createProject({
        description: input.description ?? null,
        id: createProjectId(),
        name: input.name,
        organizationId: input.organizationId,
        slug: input.slug,
      } satisfies CreateProjectRecordInput)

      return serializeProject(record)
    },

    async deleteProject(actor, input) {
      const organizationId = requireOrganizationActor(actor)
      const repository = await getRepository()
      const deleted = await repository.deleteProject({
        organizationId,
        projectId: input.projectId,
      })

      if (!deleted) {
        throw new ApiError(404, "Project not found.")
      }

      return {
        deleted: true,
        projectId: input.projectId,
      }
    },

    async getProject(actor, input) {
      const organizationId = requireOrganizationActor(actor)
      const repository = await getRepository()
      const record = await repository.findProjectById({
        organizationId,
        projectId: input.projectId,
      })

      if (!record) {
        throw new ApiError(404, "Project not found.")
      }

      return serializeProject(record)
    },

    async listProjects(actor, input) {
      const organizationId =
        input.organizationId ?? requireOrganizationActor(actor)

      assertOrganizationAccess(actor, organizationId)
      const repository = await getRepository()
      const projects = await repository.listProjects({
        organizationId,
      })

      return {
        projects: projects.map(serializeProject),
        total: projects.length,
      }
    },

    async updateProject(actor, input) {
      assertProjectUpdateValues(input.values)
      const organizationId = requireOrganizationActor(actor)
      const repository = await getRepository()
      const values = {
        ...input.values,
      } satisfies UpdateProjectRecordInput
      const record = await repository.updateProject({
        organizationId,
        projectId: input.projectId,
        values,
      })

      if (!record) {
        throw new ApiError(404, "Project not found.")
      }

      return serializeProject(record)
    },
  }
}

function assertProjectUpdateValues(values: UpdateProjectRequest): void {
  if (Object.values(values).every((field) => field === undefined)) {
    throw new ApiError(400, "At least one project field must be provided.")
  }
}

function assertOrganizationAccess(
  actor: ApiActorContext,
  organizationId: string
): void {
  if (actor.organizationId !== organizationId) {
    throw new ApiError(
      403,
      "Project routes require an organization-scoped API key for the requested organization."
    )
  }
}

function createProjectId(): string {
  return `project_${crypto.randomUUID()}`
}

function requireOrganizationActor(actor: ApiActorContext): string {
  if (!actor.organizationId) {
    throw new ApiError(
      403,
      "Project routes require an organization-scoped API key."
    )
  }

  return actor.organizationId
}

function serializeProject(project: ProjectRecord): ProjectResponse {
  return {
    createdAt: project.createdAt.toISOString(),
    description: project.description,
    id: project.id,
    name: project.name,
    organizationId: project.organizationId,
    slug: project.slug,
    updatedAt: project.updatedAt.toISOString(),
  }
}
