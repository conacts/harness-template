import type { AuditService } from "@repo/audit"
import type { Effect } from "effect"

import type { AiRepositoryError } from "../../errors.js"
import type { AiGenerationRepository } from "../../repository.js"

type AiLifecycleRepositories = {
  readonly auditService: AuditService
  readonly repository: AiGenerationRepository
}

export type RunAiLifecycleTransactionEffect = <A, E>(
  run: (repositories: AiLifecycleRepositories) => Effect.Effect<A, E>
) => Effect.Effect<A, E | AiRepositoryError>

export type AiLifecycleTransactionRunnerInput = {
  readonly auditService: AuditService
  readonly resolveRepositoryEffect: () => Effect.Effect<AiGenerationRepository, AiRepositoryError>
  readonly useDefaultTransaction: boolean
}

export type DirectAiLifecycleTransactionRunnerInput = Pick<
  AiLifecycleTransactionRunnerInput,
  "auditService" | "resolveRepositoryEffect"
>
