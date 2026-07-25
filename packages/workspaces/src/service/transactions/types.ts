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

type DatabaseWorkspacesLifecycleTransactionRunnerInput = {
  readonly mode: "database"
}

type CustomWorkspacesLifecycleTransactionRunnerInput = {
  readonly mode: "custom-transaction"
  readonly runLifecycleTransactionEffect: RunWorkspacesLifecycleTransactionEffect
}

export type DirectWorkspacesLifecycleTransactionRunnerInput = {
  readonly auditService: AuditService
  readonly mode: "direct"
  readonly resolveOutboxRepositoryEffect: () => Effect.Effect<
    WorkspaceOutboxRepository,
    WorkspaceOutboxRepositoryError
  >
  readonly resolveRepositoryEffect: () => Effect.Effect<
    WorkspaceRepository,
    WorkspaceRepositoryError
  >
}

export type WorkspacesLifecycleTransactionRunnerInput =
  | CustomWorkspacesLifecycleTransactionRunnerInput
  | DatabaseWorkspacesLifecycleTransactionRunnerInput
  | DirectWorkspacesLifecycleTransactionRunnerInput
