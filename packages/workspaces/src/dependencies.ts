import { createAuditService, type AuditService } from "@repo/audit"
import { Context, Effect, Layer } from "effect"

import { WorkspaceRepositoryError } from "./errors.js"
import { createNoopWorkspaceQueuePublisher, type WorkspaceQueuePublisher } from "./queues/index.js"
import type { WorkspaceRepository } from "./repository.js"
import { createDefaultWorkspaceRepositoryEffect } from "./repository.js"

export type WorkspaceRepositoryResolver = () => Promise<WorkspaceRepository> | WorkspaceRepository

export type CreateWorkspacesRepositoryProviderLayerOptions = {
  readonly getRepository?: WorkspaceRepositoryResolver
}

export type CreateWorkspaceQueuePublisherLayerOptions = {
  readonly queuePublisher?: WorkspaceQueuePublisher
}

export type CreateWorkspaceAuditLayerOptions = {
  readonly audit?: AuditService
}

export type CreateWorkspacesDependenciesLayerOptions = CreateWorkspaceQueuePublisherLayerOptions &
  CreateWorkspaceAuditLayerOptions &
  CreateWorkspacesRepositoryProviderLayerOptions

export class WorkspacesRepositoryProvider extends Context.Service<
  WorkspacesRepositoryProvider,
  {
    readonly getRepositoryEffect: () => Effect.Effect<WorkspaceRepository, WorkspaceRepositoryError>
  }
>()("workspaces.repositoryProvider") {}

export class WorkspaceQueuePublisherService extends Context.Service<
  WorkspaceQueuePublisherService,
  WorkspaceQueuePublisher
>()("workspaces.queuePublisher") {}

export class WorkspaceAuditService extends Context.Service<WorkspaceAuditService, AuditService>()(
  "workspaces.audit"
) {}

export function createWorkspacesRepositoryProviderLayer(
  options: CreateWorkspacesRepositoryProviderLayerOptions = {}
) {
  const getRepository = options.getRepository

  return Layer.succeed(WorkspacesRepositoryProvider)({
    getRepositoryEffect: Effect.fn("workspaces.dependencies.resolveRepository")(function* () {
      if (!getRepository) {
        return yield* createDefaultWorkspaceRepositoryEffect()
      }

      return yield* Effect.tryPromise({
        try: () => Promise.resolve(getRepository()),
        catch: (cause) =>
          new WorkspaceRepositoryError({
            cause,
            operation: "resolveWorkspaceRepository",
          }),
      })
    }),
  })
}

export function createWorkspaceQueuePublisherLayer(
  options: CreateWorkspaceQueuePublisherLayerOptions = {}
) {
  return Layer.succeed(WorkspaceQueuePublisherService)(
    options.queuePublisher ?? createNoopWorkspaceQueuePublisher()
  )
}

function createWorkspaceAuditLayer(options: CreateWorkspaceAuditLayerOptions = {}) {
  return Layer.succeed(WorkspaceAuditService)(options.audit ?? createAuditService())
}

export function createWorkspacesDependenciesLayer(
  options: CreateWorkspacesDependenciesLayerOptions = {}
) {
  return Layer.mergeAll(
    createWorkspacesRepositoryProviderLayer(options),
    createWorkspaceQueuePublisherLayer(options),
    createWorkspaceAuditLayer(options)
  )
}
