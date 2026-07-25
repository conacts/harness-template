import type { AuditService } from "@repo/audit"
import type { Effect } from "effect"

import type { EvidenceRepositoryError } from "../../errors.js"
import type { EvidenceRepository } from "../../repository/index.js"

type EvidenceLifecycleRepositories = {
  readonly auditService: AuditService
  readonly repository: EvidenceRepository
}

export type RunEvidenceLifecycleTransactionEffect = <A, E>(
  run: (repositories: EvidenceLifecycleRepositories) => Effect.Effect<A, E>
) => Effect.Effect<A, E | EvidenceRepositoryError>

type DatabaseEvidenceLifecycleTransactionRunnerInput = {
  readonly mode: "database"
}

type CustomEvidenceLifecycleTransactionRunnerInput = {
  readonly mode: "custom-transaction"
  readonly runLifecycleTransactionEffect: RunEvidenceLifecycleTransactionEffect
}

export type DirectEvidenceLifecycleTransactionRunnerInput = {
  readonly auditService: AuditService
  readonly mode: "direct"
  readonly resolveRepositoryEffect: () => Effect.Effect<EvidenceRepository, EvidenceRepositoryError>
}

export type EvidenceLifecycleTransactionRunnerInput =
  | CustomEvidenceLifecycleTransactionRunnerInput
  | DatabaseEvidenceLifecycleTransactionRunnerInput
  | DirectEvidenceLifecycleTransactionRunnerInput
