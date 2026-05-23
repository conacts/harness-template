import type { AuditService } from "@repo/audit"
import type { Effect } from "effect"

import type { WorkspaceRepositoryError } from "../../errors.js"
import type { WorkspaceRepository } from "../../repository.js"

type WorkspacesLifecycleRepositories = {
  readonly auditService: AuditService
  readonly repository: WorkspaceRepository
}

export type RunWorkspacesLifecycleTransactionEffect = <A, E>(
  run: (repositories: WorkspacesLifecycleRepositories) => Effect.Effect<A, E>
) => Effect.Effect<A, E | WorkspaceRepositoryError>

export type WorkspacesLifecycleTransactionRunnerInput = {
  readonly auditService: AuditService
  readonly resolveRepositoryEffect: () => Effect.Effect<
    WorkspaceRepository,
    WorkspaceRepositoryError
  >
  readonly useDefaultTransaction: boolean
}

export type DirectWorkspacesLifecycleTransactionRunnerInput = Pick<
  WorkspacesLifecycleTransactionRunnerInput,
  "auditService" | "resolveRepositoryEffect"
>
