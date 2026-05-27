import { createAuditService, type AuditService } from "@repo/audit"
import { Context, Effect, Layer } from "effect"

import { WorkspaceOutboxRepositoryError, WorkspaceRepositoryError } from "./errors.js"
import {
  createDefaultWorkspaceOutboxRepositoryEffect,
  createInMemoryWorkspaceOutboxRepository,
  createNoopWorkspaceQueuePublisher,
  type WorkspaceOutboxRepository,
  type WorkspaceQueuePublisher,
} from "./queues/index.js"
import type { WorkspaceRepository } from "./repository.js"
import { createDefaultWorkspaceRepositoryEffect } from "./repository.js"
import {
  createWorkspacesLifecycleTransactionRunner,
  type RunWorkspacesLifecycleTransactionEffect,
} from "./service/transactions/index.js"

export type WorkspaceRepositoryResolver = () => Promise<WorkspaceRepository> | WorkspaceRepository
export type WorkspaceOutboxRepositoryResolver = () =>
  | Promise<WorkspaceOutboxRepository>
  | WorkspaceOutboxRepository

export type CreateWorkspacesRepositoryProviderLayerOptions = {
  readonly getRepository?: WorkspaceRepositoryResolver
}

export type CreateWorkspacesOutboxRepositoryProviderLayerOptions = {
  readonly getOutboxRepository?: WorkspaceOutboxRepositoryResolver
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
  CreateWorkspacesRepositoryProviderLayerOptions &
  CreateWorkspacesOutboxRepositoryProviderLayerOptions

export class WorkspacesRepositoryProvider extends Context.Service<
  WorkspacesRepositoryProvider,
  {
    readonly getRepositoryEffect: () => Effect.Effect<WorkspaceRepository, WorkspaceRepositoryError>
  }
>()("workspaces.repositoryProvider") {}

export class WorkspacesOutboxRepositoryProvider extends Context.Service<
  WorkspacesOutboxRepositoryProvider,
  {
    readonly getOutboxRepositoryEffect: () => Effect.Effect<
      WorkspaceOutboxRepository,
      WorkspaceOutboxRepositoryError
    >
  }
>()("workspaces.outboxRepositoryProvider") {}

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

export function createWorkspacesOutboxRepositoryProviderLayer(
  options: CreateWorkspacesDependenciesLayerOptions = {}
) {
  const resolveOutboxRepositoryEffect = createResolveWorkspaceOutboxRepositoryEffect({
    getOutboxRepository: options.getOutboxRepository,
    operation: "resolveWorkspaceOutboxRepository",
    span: "workspaces.dependencies.resolveOutboxRepository",
  })

  return Layer.succeed(WorkspacesOutboxRepositoryProvider)({
    getOutboxRepositoryEffect: resolveOutboxRepositoryEffect,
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
  const resolveOutboxRepositoryEffect = createResolveWorkspaceOutboxRepositoryEffect({
    getOutboxRepository: options.getOutboxRepository,
    operation: "resolveWorkspaceTransactionOutboxRepository",
    span: "workspaces.dependencies.resolveTransactionOutboxRepository",
  })
  const resolveRepositoryEffect = createResolveWorkspaceRepositoryEffect({
    getRepository,
    operation: "resolveWorkspaceTransactionRepository",
    span: "workspaces.dependencies.resolveTransactionRepository",
  })

  return Layer.succeed(WorkspacesLifecycleTransactionRunnerService)(
    createWorkspacesLifecycleTransactionRunner({
      auditService,
      resolveOutboxRepositoryEffect,
      resolveRepositoryEffect,
      useDefaultTransaction: !getRepository,
    })
  )
}

export function createWorkspacesDependenciesLayer(
  options: CreateWorkspacesDependenciesLayerOptions = {}
) {
  const outboxRepository =
    !options.getOutboxRepository && (options.getRepository || options.runLifecycleTransactionEffect)
      ? createInMemoryWorkspaceOutboxRepository()
      : null
  const resolvedOptions = outboxRepository
    ? {
        ...options,
        getOutboxRepository: () => outboxRepository,
        runLifecycleTransactionEffect: options.runLifecycleTransactionEffect
          ? createSharedOutboxLifecycleTransactionRunner({
              outboxRepository,
              runLifecycleTransactionEffect: options.runLifecycleTransactionEffect,
            })
          : options.runLifecycleTransactionEffect,
      }
    : options

  return Layer.mergeAll(
    createWorkspacesRepositoryProviderLayer(resolvedOptions),
    createWorkspacesOutboxRepositoryProviderLayer(resolvedOptions),
    createWorkspaceQueuePublisherLayer(resolvedOptions),
    createWorkspaceAuditLayer(resolvedOptions),
    createWorkspacesLifecycleTransactionRunnerLayer(resolvedOptions)
  )
}

function createSharedOutboxLifecycleTransactionRunner(args: {
  readonly outboxRepository: WorkspaceOutboxRepository
  readonly runLifecycleTransactionEffect: RunWorkspacesLifecycleTransactionEffect
}): RunWorkspacesLifecycleTransactionEffect {
  return (run) =>
    args.runLifecycleTransactionEffect((repositories) =>
      run({
        ...repositories,
        outboxRepository: args.outboxRepository,
      })
    )
}

function createResolveWorkspaceOutboxRepositoryEffect(args: {
  readonly getOutboxRepository: WorkspaceOutboxRepositoryResolver | undefined
  readonly operation: string
  readonly span: string
}) {
  return Effect.fn(args.span)(function* () {
    const getOutboxRepository = args.getOutboxRepository

    if (!getOutboxRepository) {
      return yield* createDefaultWorkspaceOutboxRepositoryEffect()
    }

    return yield* Effect.tryPromise({
      try: () => Promise.resolve(getOutboxRepository()),
      catch: (cause) =>
        new WorkspaceOutboxRepositoryError({
          cause,
          operation: args.operation,
        }),
    })
  })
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
