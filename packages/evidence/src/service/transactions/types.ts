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

export type EvidenceLifecycleTransactionRunnerInput = {
  readonly auditService: AuditService
  readonly resolveRepositoryEffect: () => Effect.Effect<EvidenceRepository, EvidenceRepositoryError>
  readonly useDefaultTransaction: boolean
}

export type DirectEvidenceLifecycleTransactionRunnerInput = Pick<
  EvidenceLifecycleTransactionRunnerInput,
  "auditService" | "resolveRepositoryEffect"
>
