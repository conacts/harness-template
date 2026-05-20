import type { ApiActorContext } from "@repo/auth"
import { Result, type Result as ResultType } from "better-result"
import { Effect } from "effect"

import {
  ProjectNotFoundError,
  ProjectOrganizationForbiddenError,
  ProjectOrganizationRequiredError,
  ProjectRepositoryError,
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
import { createDefaultProjectRepositoryEffect } from "./repository.js"
import type {
  CreateProjectRequest,
  ProjectListQuery,
  ProjectResponse,
  UpdateProjectRequest,
} from "./schemas.js"

export type ProjectServiceResult<T> = ResultType<T, ProjectServiceError>
export type ProjectServiceEffect<T> = Effect.Effect<T, ProjectServiceError>

export type ProjectsService = {
  createProject: (
    actor: ApiActorContext,
    input: CreateProjectRequest
  ) => Promise<ProjectServiceResult<ProjectResponse>>
  createProjectEffect: (
    actor: ApiActorContext,
    input: CreateProjectRequest
  ) => ProjectServiceEffect<ProjectResponse>
  deleteProject: (
    actor: ApiActorContext,
    input: { projectId: string }
  ) => Promise<ProjectServiceResult<{ deleted: true; projectId: string }>>
  deleteProjectEffect: (
    actor: ApiActorContext,
    input: { projectId: string }
  ) => ProjectServiceEffect<{ deleted: true; projectId: string }>
  getProject: (
    actor: ApiActorContext,
    input: { projectId: string }
  ) => Promise<ProjectServiceResult<ProjectResponse>>
  getProjectEffect: (
    actor: ApiActorContext,
    input: { projectId: string }
  ) => ProjectServiceEffect<ProjectResponse>
  listProjects: (
    actor: ApiActorContext,
    input: ProjectListQuery
  ) => Promise<ProjectServiceResult<{ projects: ProjectResponse[]; total: number }>>
  listProjectsEffect: (
    actor: ApiActorContext,
    input: ProjectListQuery
  ) => ProjectServiceEffect<{ projects: ProjectResponse[]; total: number }>
  updateProject: (
    actor: ApiActorContext,
    input: { projectId: string; values: UpdateProjectRequest }
  ) => Promise<ProjectServiceResult<ProjectResponse>>
  updateProjectEffect: (
    actor: ApiActorContext,
    input: { projectId: string; values: UpdateProjectRequest }
  ) => ProjectServiceEffect<ProjectResponse>
}

export type CreateProjectsServiceOptions = {
  events?: ProjectEvents
  getRepository?: () => Promise<ProjectRepository> | ProjectRepository
}

export function createProjectsService(options: CreateProjectsServiceOptions = {}): ProjectsService {
  const events = options.events ?? createNoopProjectEvents()
  const getRepository = options.getRepository
  const resolveRepositoryEffect = Effect.fn("api.projects.service.resolveRepository")(function* () {
    if (!getRepository) {
      return yield* createDefaultProjectRepositoryEffect()
    }

    return yield* Effect.tryPromise({
      try: () => Promise.resolve(getRepository()),
      catch: (cause) =>
        new ProjectRepositoryError({
          cause,
          operation: "resolveProjectRepository",
        }),
    })
  })
  const createProjectEffect = Effect.fn("api.projects.service.create")(function* (
    actor: ApiActorContext,
    input: CreateProjectRequest
  ) {
    yield* assertOrganizationAccessEffect(actor, input.organizationId)

    const repository = yield* resolveRepositoryEffect()
    const record = yield* repository.createProjectEffect({
      description: input.description ?? null,
      id: createProjectId(),
      name: input.name,
      organizationId: input.organizationId,
      slug: input.slug,
    } satisfies CreateProjectRecordInput)

    yield* events.publishProjectCreatedEffect({
      projectId: record.id,
    })

    return serializeProject(record)
  })
  const deleteProjectEffect = Effect.fn("api.projects.service.delete")(function* (
    actor: ApiActorContext,
    input: { projectId: string }
  ) {
    const organizationId = yield* requireOrganizationActorEffect(actor)
    const repository = yield* resolveRepositoryEffect()
    const deleted = yield* repository.deleteProjectEffect({
      organizationId,
      projectId: input.projectId,
    })

    if (!deleted) {
      return yield* Effect.fail(new ProjectNotFoundError({ projectId: input.projectId }))
    }

    const result: { deleted: true; projectId: string } = {
      deleted: true,
      projectId: input.projectId,
    }

    return result
  })
  const getProjectEffect = Effect.fn("api.projects.service.get")(function* (
    actor: ApiActorContext,
    input: { projectId: string }
  ) {
    const organizationId = yield* requireOrganizationActorEffect(actor)
    const repository = yield* resolveRepositoryEffect()
    const record = yield* repository.findProjectByIdEffect({
      organizationId,
      projectId: input.projectId,
    })

    if (!record) {
      return yield* Effect.fail(new ProjectNotFoundError({ projectId: input.projectId }))
    }

    return serializeProject(record)
  })
  const listProjectsEffect = Effect.fn("api.projects.service.list")(function* (
    actor: ApiActorContext,
    input: ProjectListQuery
  ) {
    const organizationId = input.organizationId ?? (yield* requireOrganizationActorEffect(actor))

    yield* assertOrganizationAccessEffect(actor, organizationId)

    const repository = yield* resolveRepositoryEffect()
    const projects = yield* repository.listProjectsEffect({
      organizationId,
    })

    return {
      projects: projects.map(serializeProject),
      total: projects.length,
    }
  })
  const updateProjectEffect = Effect.fn("api.projects.service.update")(function* (
    actor: ApiActorContext,
    input: { projectId: string; values: UpdateProjectRequest }
  ) {
    yield* assertProjectUpdateValuesEffect(input.values)

    const organizationId = yield* requireOrganizationActorEffect(actor)
    const repository = yield* resolveRepositoryEffect()
    const values = {
      ...input.values,
    } satisfies UpdateProjectRecordInput
    const record = yield* repository.updateProjectEffect({
      organizationId,
      projectId: input.projectId,
      values,
    })

    if (!record) {
      return yield* Effect.fail(new ProjectNotFoundError({ projectId: input.projectId }))
    }

    return serializeProject(record)
  })

  return {
    createProject: (actor, input) => runProjectServiceResult(createProjectEffect(actor, input)),
    createProjectEffect,
    deleteProject: (actor, input) => runProjectServiceResult(deleteProjectEffect(actor, input)),
    deleteProjectEffect,
    getProject: (actor, input) => runProjectServiceResult(getProjectEffect(actor, input)),
    getProjectEffect,
    listProjects: (actor, input) => runProjectServiceResult(listProjectsEffect(actor, input)),
    listProjectsEffect,
    updateProject: (actor, input) => runProjectServiceResult(updateProjectEffect(actor, input)),
    updateProjectEffect,
  }
}

function runProjectServiceResult<T>(
  effect: ProjectServiceEffect<T>
): Promise<ProjectServiceResult<T>> {
  return Effect.runPromise(
    Effect.match(effect, {
      onFailure: (error): ProjectServiceResult<T> => Result.err(error),
      onSuccess: (value): ProjectServiceResult<T> => Result.ok(value),
    })
  )
}

const assertProjectUpdateValuesEffect = Effect.fn("api.projects.service.assertUpdateValues")(
  function* (values: UpdateProjectRequest) {
    if (Object.values(values).every((field) => field === undefined)) {
      return yield* Effect.fail(new ProjectUpdateEmptyError())
    }
  }
)

const assertOrganizationAccessEffect = Effect.fn("api.projects.service.assertOrganizationAccess")(
  function* (actor: ApiActorContext, organizationId: string) {
    if (actor.organizationId !== organizationId) {
      return yield* Effect.fail(
        new ProjectOrganizationForbiddenError({
          actorOrganizationId: actor.organizationId,
          organizationId,
        })
      )
    }
  }
)

const requireOrganizationActorEffect = Effect.fn("api.projects.service.requireOrganizationActor")(
  function* (actor: ApiActorContext) {
    if (!actor.organizationId) {
      return yield* Effect.fail(new ProjectOrganizationRequiredError())
    }

    return actor.organizationId
  }
)

function createProjectId(): string {
  return `project_${crypto.randomUUID()}`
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
