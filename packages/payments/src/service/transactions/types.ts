import type { AuditService } from "@repo/audit"
import type { Effect } from "effect"

import type { PaymentsAuditRecordError, PaymentsRepositoryError } from "../../errors.js"
import type { PaymentsRepository } from "../../repository/types.js"

type PaymentsLifecycleRepository = Pick<
  PaymentsRepository,
  | "claimPendingCheckoutSessionRecordEffect"
  | "createBillingCustomerRecordEffect"
  | "createCheckoutSessionRecordEffect"
  | "findBillingCustomerByIdEffect"
  | "findBillingSubscriptionByProviderEffect"
  | "findCheckoutSessionByIdEffect"
  | "markCheckoutSessionCompletedEffect"
  | "upsertSubscriptionSnapshotEffect"
>

type PaymentsLifecycleRepositories = {
  readonly auditService: AuditService
  readonly repository: PaymentsLifecycleRepository
}

export type RunPaymentsLifecycleTransactionEffect = <A, E>(
  run: (repositories: PaymentsLifecycleRepositories) => Effect.Effect<A, E>
) => Effect.Effect<A, E | PaymentsAuditRecordError | PaymentsRepositoryError>

type DatabasePaymentsLifecycleTransactionRunnerInput = {
  readonly mode: "database"
}

type CustomPaymentsLifecycleTransactionRunnerInput = {
  readonly mode: "custom-transaction"
  readonly runLifecycleTransactionEffect: RunPaymentsLifecycleTransactionEffect
}

export type DirectPaymentsLifecycleTransactionRunnerInput = {
  readonly auditService: AuditService
  readonly mode: "direct"
  readonly resolveRepositoryEffect: () => Effect.Effect<PaymentsRepository, PaymentsRepositoryError>
}

export type PaymentsLifecycleTransactionRunnerInput =
  | CustomPaymentsLifecycleTransactionRunnerInput
  | DatabasePaymentsLifecycleTransactionRunnerInput
  | DirectPaymentsLifecycleTransactionRunnerInput
