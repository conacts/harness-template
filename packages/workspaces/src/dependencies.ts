import { createAuditService, type AuditService } from "@repo/audit"
import { Context, Effect, Layer } from "effect"

import { WorkspaceOutboxRepositoryError, WorkspaceRepositoryError } from "./errors.js"
import {
  createDefaultWorkspaceOutboxRepositoryEffect,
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
export type WorkspacesPersistenceMode = "custom-transaction" | "database" | "direct"

export type CreateWorkspacesRepositoryProviderLayerOptions = {
  readonly getRepository?: WorkspaceRepositoryResolver
}

export type CreateWorkspacesOutboxRepositoryProviderLayerOptions = {
  readonly getOutboxRepository?: WorkspaceOutboxRepositoryResolver
}

export type CreateWorkspaceQueuePublisherLayerOptions = {
  readonly queuePublisher?: WorkspaceQueuePublisher
}

type CreateDatabaseWorkspacesDependenciesLayerOptions = {
  readonly audit?: never
  readonly getOutboxRepository?: never
  readonly getRepository?: never
  readonly persistenceMode?: "database"
  readonly runLifecycleTransactionEffect?: never
}

type CreateDirectWorkspacesDependenciesLayerOptions = {
  readonly audit?: AuditService
  readonly persistenceMode: "direct"
  readonly runLifecycleTransactionEffect?: never
} & (
  | {
      readonly getOutboxRepository?: never
      readonly getRepository?: never
    }
  | {
      readonly getOutboxRepository: WorkspaceOutboxRepositoryResolver
      readonly getRepository: WorkspaceRepositoryResolver
    }
)

type CreateCustomTransactionWorkspacesDependenciesLayerOptions = {
  readonly audit?: never
  readonly getOutboxRepository: WorkspaceOutboxRepositoryResolver
  readonly getRepository: WorkspaceRepositoryResolver
  readonly persistenceMode: "custom-transaction"
  readonly runLifecycleTransactionEffect: RunWorkspacesLifecycleTransactionEffect
}

export type CreateWorkspacesDependenciesLayerOptions = CreateWorkspaceQueuePublisherLayerOptions &
  (
    | CreateCustomTransactionWorkspacesDependenciesLayerOptions
    | CreateDatabaseWorkspacesDependenciesLayerOptions
    | CreateDirectWorkspacesDependenciesLayerOptions
  )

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
  options: CreateWorkspacesOutboxRepositoryProviderLayerOptions = {}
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

function createWorkspacesLifecycleTransactionRunnerLayer(
  options: CreateWorkspacesDependenciesLayerOptions
) {
  const runLifecycleTransactionEffect = (() => {
    switch (options.persistenceMode) {
      case undefined:
      case "database":
        return createWorkspacesLifecycleTransactionRunner({
          mode: "database",
        })
      case "direct":
        return createWorkspacesLifecycleTransactionRunner({
          auditService: options.audit ?? createAuditService(),
          mode: "direct",
          resolveOutboxRepositoryEffect: createResolveWorkspaceOutboxRepositoryEffect({
            getOutboxRepository: options.getOutboxRepository,
            operation: "resolveWorkspaceTransactionOutboxRepository",
            span: "workspaces.dependencies.resolveTransactionOutboxRepository",
          }),
          resolveRepositoryEffect: createResolveWorkspaceRepositoryEffect({
            getRepository: options.getRepository,
            operation: "resolveWorkspaceTransactionRepository",
            span: "workspaces.dependencies.resolveTransactionRepository",
          }),
        })
      case "custom-transaction":
        return createWorkspacesLifecycleTransactionRunner({
          mode: "custom-transaction",
          runLifecycleTransactionEffect: options.runLifecycleTransactionEffect,
        })
    }
  })()

  return Layer.succeed(WorkspacesLifecycleTransactionRunnerService)(runLifecycleTransactionEffect)
}

export function createWorkspacesDependenciesLayer(
  options: CreateWorkspacesDependenciesLayerOptions = {}
) {
  validateWorkspacesPersistenceOptions(options)

  return Layer.mergeAll(
    createWorkspacesRepositoryProviderLayer({
      getRepository: options.getRepository,
    }),
    createWorkspacesOutboxRepositoryProviderLayer({
      getOutboxRepository: options.getOutboxRepository,
    }),
    createWorkspaceQueuePublisherLayer(options),
    createWorkspacesLifecycleTransactionRunnerLayer(options)
  )
}

type WorkspacesPersistenceOptionsValidationInput = {
  readonly audit?: unknown
  readonly getOutboxRepository?: unknown
  readonly getRepository?: unknown
  readonly persistenceMode?: unknown
  readonly runLifecycleTransactionEffect?: unknown
}

function validateWorkspacesPersistenceOptions(
  options: WorkspacesPersistenceOptionsValidationInput
): void {
  const persistenceMode = options.persistenceMode

  switch (persistenceMode) {
    case undefined:
    case "database":
      if (
        options.audit !== undefined ||
        options.getOutboxRepository !== undefined ||
        options.getRepository !== undefined ||
        options.runLifecycleTransactionEffect !== undefined
      ) {
        throw new TypeError(
          "Workspaces database persistence does not accept audit, repository, outbox repository, or lifecycle transaction runner overrides. Select direct or custom-transaction persistence explicitly."
        )
      }
      return
    case "direct": {
      if (options.runLifecycleTransactionEffect !== undefined) {
        throw new TypeError(
          "Workspaces direct persistence does not accept a lifecycle transaction runner. Select custom-transaction persistence explicitly."
        )
      }

      const hasRepository = typeof options.getRepository === "function"
      const hasOutboxRepository = typeof options.getOutboxRepository === "function"

      if (hasRepository !== hasOutboxRepository) {
        throw new TypeError(
          "Workspaces direct persistence requires getRepository and getOutboxRepository to be provided together."
        )
      }
      return
    }
    case "custom-transaction":
      if (options.audit !== undefined) {
        throw new TypeError(
          "Workspaces custom-transaction persistence does not accept an audit override. The lifecycle transaction runner must provide its transaction-scoped audit service."
        )
      }
      if (typeof options.runLifecycleTransactionEffect !== "function") {
        throw new TypeError(
          "Workspaces custom-transaction persistence requires runLifecycleTransactionEffect."
        )
      }
      if (
        typeof options.getRepository !== "function" ||
        typeof options.getOutboxRepository !== "function"
      ) {
        throw new TypeError(
          "Workspaces custom-transaction persistence requires getRepository and getOutboxRepository for pre-transaction and post-commit reads."
        )
      }
      return
    default:
      throw new TypeError(`Unsupported Workspaces persistence mode: ${String(persistenceMode)}.`)
  }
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
