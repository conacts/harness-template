import { createAuditService, type AuditService } from "@repo/audit"
import { Context, Effect, Layer } from "effect"

import { WorkspaceRepositoryError } from "./errors.js"
import { createNoopWorkspaceQueuePublisher, type WorkspaceQueuePublisher } from "./queues/index.js"
import type { WorkspaceRepository } from "./repository.js"
import { createDefaultWorkspaceRepositoryEffect } from "./repository.js"
import {
  createWorkspacesLifecycleTransactionRunner,
  type RunWorkspacesLifecycleTransactionEffect,
} from "./service/transactions/index.js"

export type WorkspaceRepositoryResolver = () => Promise<WorkspaceRepository> | WorkspaceRepository

export type CreateWorkspacesRepositoryProviderLayerOptions = {
  readonly getRepository?: WorkspaceRepositoryResolver
}

export type CreateWorkspacesLifecycleTransactionRunnerLayerOptions = {
  readonly runLifecycleTransactionEffect?: RunWorkspacesLifecycleTransactionEffect
}

export type CreateWorkspaceQueuePublisherLayerOptions = {
  readonly queuePublisher?: WorkspaceQueuePublisher
}

export type CreateWorkspaceAuditLayerOptions = {
  readonly audit?: AuditService
}

export type CreateWorkspacesDependenciesLayerOptions = CreateWorkspaceQueuePublisherLayerOptions &
  CreateWorkspaceAuditLayerOptions &
  CreateWorkspacesLifecycleTransactionRunnerLayerOptions &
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

export class WorkspacesLifecycleTransactionRunnerService extends Context.Service<
  WorkspacesLifecycleTransactionRunnerService,
  RunWorkspacesLifecycleTransactionEffect
>()("workspaces.lifecycleTransactionRunner") {}

export function createWorkspacesRepositoryProviderLayer(
  options: CreateWorkspacesRepositoryProviderLayerOptions = {}
) {
  const resolveRepositoryEffect = createResolveWorkspaceRepositoryEffect({
    getRepository: options.getRepository,
    operation: "resolveWorkspaceRepository",
    span: "workspaces.dependencies.resolveRepository",
  })

  return Layer.succeed(WorkspacesRepositoryProvider)({
    getRepositoryEffect: resolveRepositoryEffect,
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

function createWorkspacesLifecycleTransactionRunnerLayer(
  options: CreateWorkspacesDependenciesLayerOptions = {}
) {
  if (options.runLifecycleTransactionEffect) {
    return Layer.succeed(WorkspacesLifecycleTransactionRunnerService)(
      options.runLifecycleTransactionEffect
    )
  }

  const getRepository = options.getRepository
  const auditService = options.audit ?? createAuditService()
  const resolveRepositoryEffect = createResolveWorkspaceRepositoryEffect({
    getRepository,
    operation: "resolveWorkspaceTransactionRepository",
    span: "workspaces.dependencies.resolveTransactionRepository",
  })

  return Layer.succeed(WorkspacesLifecycleTransactionRunnerService)(
    createWorkspacesLifecycleTransactionRunner({
      auditService,
      resolveRepositoryEffect,
      useDefaultTransaction: !getRepository,
    })
  )
}

export function createWorkspacesDependenciesLayer(
  options: CreateWorkspacesDependenciesLayerOptions = {}
) {
  return Layer.mergeAll(
    createWorkspacesRepositoryProviderLayer(options),
    createWorkspaceQueuePublisherLayer(options),
    createWorkspaceAuditLayer(options),
    createWorkspacesLifecycleTransactionRunnerLayer(options)
  )
}

function createResolveWorkspaceRepositoryEffect(args: {
  readonly getRepository: WorkspaceRepositoryResolver | undefined
  readonly operation: string
  readonly span: string
}) {
  return Effect.fn(args.span)(function* () {
    const getRepository = args.getRepository

    if (!getRepository) {
      return yield* createDefaultWorkspaceRepositoryEffect()
    }

    return yield* Effect.tryPromise({
      try: () => Promise.resolve(getRepository()),
      catch: (cause) =>
        new WorkspaceRepositoryError({
          cause,
          operation: args.operation,
        }),
    })
  })
}
