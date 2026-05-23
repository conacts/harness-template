import type { AuditService } from "@repo/audit"
import type { Effect } from "effect"

import type { AgentsRepositoryError } from "../../errors.js"
import type { AgentsRepository } from "../../repository/index.js"

type AgentsLifecycleRepositories = {
  readonly auditService: AuditService
  readonly repository: AgentsRepository
}

export type RunAgentsLifecycleTransactionEffect = <A, E>(
  run: (repositories: AgentsLifecycleRepositories) => Effect.Effect<A, E>
) => Effect.Effect<A, E | AgentsRepositoryError>

export type AgentsLifecycleTransactionRunnerInput = {
  readonly auditService: AuditService
  readonly resolveRepositoryEffect: () => Effect.Effect<AgentsRepository, AgentsRepositoryError>
  readonly useDefaultTransaction: boolean
}

export type DirectAgentsLifecycleTransactionRunnerInput = Pick<
  AgentsLifecycleTransactionRunnerInput,
  "auditService" | "resolveRepositoryEffect"
>
