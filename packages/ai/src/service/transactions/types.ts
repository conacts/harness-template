import type { AuditService } from "@repo/audit"
import type { Effect } from "effect"

import type { AiRepositoryError } from "../../errors.js"
import type { AiGenerationRepository } from "../../repository.js"

type AiLifecycleRepository = Pick<
  AiGenerationRepository,
  | "aiWorkspaceBelongsToOrganizationEffect"
  | "completeGenerationEffect"
  | "createGenerationEffect"
  | "failGenerationEffect"
>

type AiLifecycleRepositories = {
  readonly auditService: AuditService
  readonly repository: AiLifecycleRepository
}

export type RunAiLifecycleTransactionEffect = <A, E>(
  run: (repositories: AiLifecycleRepositories) => Effect.Effect<A, E>
) => Effect.Effect<A, E | AiRepositoryError>

type DatabaseAiLifecycleTransactionRunnerInput = {
  readonly mode: "database"
}

type CustomAiLifecycleTransactionRunnerInput = {
  readonly mode: "custom-transaction"
  readonly runLifecycleTransactionEffect: RunAiLifecycleTransactionEffect
}

export type DirectAiLifecycleTransactionRunnerInput = {
  readonly auditService: AuditService
  readonly mode: "direct"
  readonly resolveRepositoryEffect: () => Effect.Effect<AiGenerationRepository, AiRepositoryError>
}

export type AiLifecycleTransactionRunnerInput =
  | CustomAiLifecycleTransactionRunnerInput
  | DatabaseAiLifecycleTransactionRunnerInput
  | DirectAiLifecycleTransactionRunnerInput
