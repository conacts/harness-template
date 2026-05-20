import type { ApiActorContext } from "@repo/auth"
import { Result, type Result as ResultType } from "better-result"

import {
  ProjectNotFoundError,
  ProjectOrganizationForbiddenError,
  ProjectOrganizationRequiredError,
  ProjectUpdateEmptyError,
  type ProjectServiceError,
} from "./errors.js"
import { createNoopProjectEvents, type ProjectEvents } from "./events.js"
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

export type ProjectServiceResult<T> = ResultType<T, ProjectServiceError>

export type ProjectsService = {
  createProject: (
    actor: ApiActorContext,
    input: CreateProjectRequest
  ) => Promise<ProjectServiceResult<ProjectResponse>>
  deleteProject: (
    actor: ApiActorContext,
    input: { projectId: string }
  ) => Promise<ProjectServiceResult<{ deleted: true; projectId: string }>>
  getProject: (
    actor: ApiActorContext,
    input: { projectId: string }
  ) => Promise<ProjectServiceResult<ProjectResponse>>
  listProjects: (
    actor: ApiActorContext,
    input: ProjectListQuery
  ) => Promise<ProjectServiceResult<{ projects: ProjectResponse[]; total: number }>>
  updateProject: (
    actor: ApiActorContext,
    input: { projectId: string; values: UpdateProjectRequest }
  ) => Promise<ProjectServiceResult<ProjectResponse>>
}

export type CreateProjectsServiceOptions = {
  events?: ProjectEvents
  getRepository?: () => Promise<ProjectRepository> | ProjectRepository
}

export function createProjectsService(options: CreateProjectsServiceOptions = {}): ProjectsService {
  const events = options.events ?? createNoopProjectEvents()
  const getRepository = options.getRepository ?? createDefaultProjectRepository

  return {
    async createProject(actor, input) {
      const access = assertOrganizationAccess(actor, input.organizationId)

      if (Result.isError(access)) {
        return Result.err(access.error)
      }

      const repository = await getRepository()
      const record = await repository.createProject({
        description: input.description ?? null,
        id: createProjectId(),
        name: input.name,
        organizationId: input.organizationId,
        slug: input.slug,
      } satisfies CreateProjectRecordInput)

      await events.publishProjectCreated({
        projectId: record.id,
      })

      return Result.ok(serializeProject(record))
    },

    async deleteProject(actor, input) {
      const organization = requireOrganizationActor(actor)

      if (Result.isError(organization)) {
        return Result.err(organization.error)
      }

      const repository = await getRepository()
      const deleted = await repository.deleteProject({
        organizationId: organization.value,
        projectId: input.projectId,
      })

      if (!deleted) {
        return Result.err(new ProjectNotFoundError({ projectId: input.projectId }))
      }

      return Result.ok({
        deleted: true,
        projectId: input.projectId,
      })
    },

    async getProject(actor, input) {
      const organization = requireOrganizationActor(actor)

      if (Result.isError(organization)) {
        return Result.err(organization.error)
      }

      const repository = await getRepository()
      const record = await repository.findProjectById({
        organizationId: organization.value,
        projectId: input.projectId,
      })

      if (!record) {
        return Result.err(new ProjectNotFoundError({ projectId: input.projectId }))
      }

      return Result.ok(serializeProject(record))
    },

    async listProjects(actor, input) {
      const organization = input.organizationId
        ? Result.ok(input.organizationId)
        : requireOrganizationActor(actor)

      if (Result.isError(organization)) {
        return Result.err(organization.error)
      }

      const access = assertOrganizationAccess(actor, organization.value)

      if (Result.isError(access)) {
        return Result.err(access.error)
      }

      const repository = await getRepository()
      const projects = await repository.listProjects({
        organizationId: organization.value,
      })

      return Result.ok({
        projects: projects.map(serializeProject),
        total: projects.length,
      })
    },

    async updateProject(actor, input) {
      const updateValues = assertProjectUpdateValues(input.values)

      if (Result.isError(updateValues)) {
        return Result.err(updateValues.error)
      }

      const organization = requireOrganizationActor(actor)

      if (Result.isError(organization)) {
        return Result.err(organization.error)
      }

      const repository = await getRepository()
      const values = {
        ...input.values,
      } satisfies UpdateProjectRecordInput
      const record = await repository.updateProject({
        organizationId: organization.value,
        projectId: input.projectId,
        values,
      })

      if (!record) {
        return Result.err(new ProjectNotFoundError({ projectId: input.projectId }))
      }

      return Result.ok(serializeProject(record))
    },
  }
}

function assertProjectUpdateValues(
  values: UpdateProjectRequest
): ResultType<void, ProjectUpdateEmptyError> {
  if (Object.values(values).every((field) => field === undefined)) {
    return Result.err(new ProjectUpdateEmptyError())
  }

  return Result.ok(undefined)
}

function assertOrganizationAccess(
  actor: ApiActorContext,
  organizationId: string
): ResultType<void, ProjectOrganizationForbiddenError> {
  if (actor.organizationId !== organizationId) {
    return Result.err(
      new ProjectOrganizationForbiddenError({
        actorOrganizationId: actor.organizationId,
        organizationId,
      })
    )
  }

  return Result.ok(undefined)
}

function createProjectId(): string {
  return `project_${crypto.randomUUID()}`
}

function requireOrganizationActor(
  actor: ApiActorContext
): ResultType<string, ProjectOrganizationRequiredError> {
  if (!actor.organizationId) {
    return Result.err(new ProjectOrganizationRequiredError())
  }

  return Result.ok(actor.organizationId)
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
