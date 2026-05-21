import { createAuditService, type AuditService } from "@repo/audit"
import { Context, Effect, Layer } from "effect"

import { ProjectRepositoryError } from "./errors.js"
import { createNoopProjectEvents, type ProjectEvents } from "./events.js"
import type { ProjectRepository } from "./repository.js"
import { createDefaultProjectRepositoryEffect } from "./repository.js"

export type ProjectRepositoryResolver = () => Promise<ProjectRepository> | ProjectRepository

export type CreateProjectsRepositoryProviderLayerOptions = {
  readonly getRepository?: ProjectRepositoryResolver
}

export type CreateProjectEventsLayerOptions = {
  readonly events?: ProjectEvents
}

export type CreateProjectAuditLayerOptions = {
  readonly audit?: AuditService
}

export type CreateProjectsDependenciesLayerOptions = CreateProjectEventsLayerOptions &
  CreateProjectAuditLayerOptions &
  CreateProjectsRepositoryProviderLayerOptions

export class ProjectsRepositoryProvider extends Context.Service<
  ProjectsRepositoryProvider,
  {
    readonly getRepositoryEffect: () => Effect.Effect<ProjectRepository, ProjectRepositoryError>
  }
>()("api.projects.repositoryProvider") {}

export class ProjectEventsService extends Context.Service<ProjectEventsService, ProjectEvents>()(
  "api.projects.events"
) {}

export class ProjectAuditService extends Context.Service<ProjectAuditService, AuditService>()(
  "api.projects.audit"
) {}

export function createProjectsRepositoryProviderLayer(
  options: CreateProjectsRepositoryProviderLayerOptions = {}
) {
  const getRepository = options.getRepository

  return Layer.succeed(ProjectsRepositoryProvider)({
    getRepositoryEffect: Effect.fn("api.projects.dependencies.resolveRepository")(function* () {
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
    }),
  })
}

export function createProjectEventsLayer(options: CreateProjectEventsLayerOptions = {}) {
  return Layer.succeed(ProjectEventsService)(options.events ?? createNoopProjectEvents())
}

function createProjectAuditLayer(options: CreateProjectAuditLayerOptions = {}) {
  return Layer.succeed(ProjectAuditService)(options.audit ?? createAuditService())
}

export function createProjectsDependenciesLayer(
  options: CreateProjectsDependenciesLayerOptions = {}
) {
  return Layer.mergeAll(
    createProjectsRepositoryProviderLayer(options),
    createProjectEventsLayer(options),
    createProjectAuditLayer(options)
  )
}
