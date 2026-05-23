import type { AuditService } from "@repo/audit"
import type { Effect } from "effect"

import type { PaymentsRepositoryError } from "../../errors.js"
import type { PaymentsRepository } from "../../repository/index.js"

type PaymentsLifecycleRepositories = {
  readonly auditService: AuditService
  readonly repository: PaymentsRepository
}

export type RunPaymentsLifecycleTransactionEffect = <A, E>(
  run: (repositories: PaymentsLifecycleRepositories) => Effect.Effect<A, E>
) => Effect.Effect<A, E | PaymentsRepositoryError>

export type PaymentsLifecycleTransactionRunnerInput = {
  readonly auditService: AuditService
  readonly resolveRepositoryEffect: () => Effect.Effect<PaymentsRepository, PaymentsRepositoryError>
  readonly useDefaultTransaction: boolean
}

export type DirectPaymentsLifecycleTransactionRunnerInput = Pick<
  PaymentsLifecycleTransactionRunnerInput,
  "auditService" | "resolveRepositoryEffect"
>
