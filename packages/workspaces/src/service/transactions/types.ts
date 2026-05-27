import type { AuditService } from "@repo/audit"
import type { Effect } from "effect"

import type { WorkspaceOutboxRepositoryError, WorkspaceRepositoryError } from "../../errors.js"
import type { WorkspaceOutboxRepository } from "../../queues/outbox.js"
import type { WorkspaceRepository } from "../../repository.js"

type WorkspacesLifecycleRepositories = {
  readonly auditService: AuditService
  readonly outboxRepository: WorkspaceOutboxRepository
  readonly repository: WorkspaceRepository
}

export type RunWorkspacesLifecycleTransactionEffect = <A, E>(
  run: (repositories: WorkspacesLifecycleRepositories) => Effect.Effect<A, E>
) => Effect.Effect<A, E | WorkspaceOutboxRepositoryError | WorkspaceRepositoryError>

export type WorkspacesLifecycleTransactionRunnerInput = {
  readonly auditService: AuditService
  readonly resolveOutboxRepositoryEffect: () => Effect.Effect<
    WorkspaceOutboxRepository,
    WorkspaceOutboxRepositoryError
  >
  readonly resolveRepositoryEffect: () => Effect.Effect<
    WorkspaceRepository,
    WorkspaceRepositoryError
  >
  readonly useDefaultTransaction: boolean
}

export type DirectWorkspacesLifecycleTransactionRunnerInput = Pick<
  WorkspacesLifecycleTransactionRunnerInput,
  "auditService" | "resolveOutboxRepositoryEffect" | "resolveRepositoryEffect"
>
