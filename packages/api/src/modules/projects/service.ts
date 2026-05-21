import type { ApiActorContext } from "@repo/auth"
import { Effect } from "effect"

import {
  ProjectAuditRecordError,
  ProjectNotFoundError,
  ProjectOrganizationForbiddenError,
  ProjectOrganizationRequiredError,
  ProjectUpdateEmptyError,
  type ProjectServiceError,
} from "./errors.js"
import {
  createProjectsDependenciesLayer,
  ProjectAuditService,
  ProjectEventsService,
  ProjectsRepositoryProvider,
  type CreateProjectsDependenciesLayerOptions,
} from "./dependencies.js"
import type {
  CreateProjectRecordInput,
  ProjectRecord,
  UpdateProjectRecordInput,
} from "./repository.js"
import type {
  CreateProjectRequest,
  ProjectListQuery,
  ProjectResponse,
  UpdateProjectRequest,
} from "./schemas.js"

export type ProjectServiceEffect<T> = Effect.Effect<T, ProjectServiceError>

export type ProjectsService = {
  readonly createProjectEffect: (
    actor: ApiActorContext,
    input: CreateProjectRequest
  ) => ProjectServiceEffect<ProjectResponse>
  readonly deleteProjectEffect: (
    actor: ApiActorContext,
    input: { readonly projectId: string }
  ) => ProjectServiceEffect<{ readonly deleted: true; readonly projectId: string }>
  readonly getProjectEffect: (
    actor: ApiActorContext,
    input: { readonly projectId: string }
  ) => ProjectServiceEffect<ProjectResponse>
  readonly listProjectsEffect: (
    actor: ApiActorContext,
    input: ProjectListQuery
  ) => ProjectServiceEffect<{ readonly projects: ProjectResponse[]; readonly total: number }>
  readonly updateProjectEffect: (
    actor: ApiActorContext,
    input: { readonly projectId: string; readonly values: UpdateProjectRequest }
  ) => ProjectServiceEffect<ProjectResponse>
}

export type CreateProjectsServiceOptions = CreateProjectsDependenciesLayerOptions

export function createProjectsService(options: CreateProjectsServiceOptions = {}): ProjectsService {
  const dependenciesLayer = createProjectsDependenciesLayer(options)

  return {
    createProjectEffect: (actor, input) =>
      Effect.provide(createProjectEffect(actor, input), dependenciesLayer),
    deleteProjectEffect: (actor, input) =>
      Effect.provide(deleteProjectEffect(actor, input), dependenciesLayer),
    getProjectEffect: (actor, input) =>
      Effect.provide(getProjectEffect(actor, input), dependenciesLayer),
    listProjectsEffect: (actor, input) =>
      Effect.provide(listProjectsEffect(actor, input), dependenciesLayer),
    updateProjectEffect: (actor, input) =>
      Effect.provide(updateProjectEffect(actor, input), dependenciesLayer),
  }
}

const createProjectEffect = Effect.fn("api.projects.service.create")(function* (
  actor: ApiActorContext,
  input: CreateProjectRequest
) {
  yield* assertOrganizationAccessEffect(actor, input.organizationId)

  const repositoryProvider = yield* ProjectsRepositoryProvider
  const audit = yield* ProjectAuditService
  const events = yield* ProjectEventsService
  const repository = yield* repositoryProvider.getRepositoryEffect()
  const record = yield* repository.createProjectEffect({
    description: input.description ?? null,
    id: createProjectId(),
    name: input.name,
    organizationId: input.organizationId,
    slug: input.slug,
  } satisfies CreateProjectRecordInput)

  yield* audit
    .recordAuditEventEffect({
      action: "project.created",
      actor: {
        id: actor.apiKeyId,
        type: actor.actorType,
      },
      message: "Project created.",
      metadata: {
        actorConfigId: actor.configId,
        actorEnvironment: actor.environment,
        projectSlug: record.slug,
      },
      organizationId: record.organizationId,
      outcome: "success",
      resource: {
        id: record.id,
        type: "project",
      },
    })
    .pipe(Effect.mapError((cause) => new ProjectAuditRecordError({ cause })))

  yield* events.publishProjectCreatedEffect({
    projectId: record.id,
  })

  return serializeProject(record)
})

const deleteProjectEffect = Effect.fn("api.projects.service.delete")(function* (
  actor: ApiActorContext,
  input: { readonly projectId: string }
) {
  const organizationId = yield* requireOrganizationActorEffect(actor)
  const repositoryProvider = yield* ProjectsRepositoryProvider
  const repository = yield* repositoryProvider.getRepositoryEffect()
  const deleted = yield* repository.deleteProjectEffect({
    organizationId,
    projectId: input.projectId,
  })

  if (!deleted) {
    return yield* Effect.fail(new ProjectNotFoundError({ projectId: input.projectId }))
  }

  const result = {
    deleted: true,
    projectId: input.projectId,
  } satisfies { readonly deleted: true; readonly projectId: string }

  return result
})

const getProjectEffect = Effect.fn("api.projects.service.get")(function* (
  actor: ApiActorContext,
  input: { readonly projectId: string }
) {
  const organizationId = yield* requireOrganizationActorEffect(actor)
  const repositoryProvider = yield* ProjectsRepositoryProvider
  const repository = yield* repositoryProvider.getRepositoryEffect()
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

  const repositoryProvider = yield* ProjectsRepositoryProvider
  const repository = yield* repositoryProvider.getRepositoryEffect()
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
  input: { readonly projectId: string; readonly values: UpdateProjectRequest }
) {
  yield* assertProjectUpdateValuesEffect(input.values)

  const organizationId = yield* requireOrganizationActorEffect(actor)
  const repositoryProvider = yield* ProjectsRepositoryProvider
  const repository = yield* repositoryProvider.getRepositoryEffect()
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
