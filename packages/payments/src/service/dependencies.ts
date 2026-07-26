import { createAuditService } from "@repo/audit"
import { Effect } from "effect"

import { PaymentsRepositoryError } from "../errors.js"
import {
  createBillingCheckoutSessionId,
  createBillingCustomerId,
  createBillingSubscriptionId,
} from "../ids.js"
import {
  createStripeBillingProvider,
  type StripeBillingProvider,
} from "../providers/stripe/billing.js"
import {
  createDefaultPaymentsRepositoryEffect,
  type PaymentsRepository,
} from "../repository/index.js"
import {
  createPaymentsLifecycleTransactionRunner,
  type RunPaymentsLifecycleTransactionEffect,
} from "./transactions/index.js"
import type { CreatePaymentsServiceOptions } from "./types.js"

export type PaymentsServiceDependencies = {
  readonly createCheckoutSessionId: () => string
  readonly createCustomerId: () => string
  readonly createSubscriptionId: () => string
  readonly now: () => Date
  readonly packageName: string
  readonly resolveRepositoryEffect: () => Effect.Effect<PaymentsRepository, PaymentsRepositoryError>
  readonly runLifecycleTransactionEffect: RunPaymentsLifecycleTransactionEffect
  readonly stripe: StripeBillingProvider
}

export function createPaymentsServiceDependencies(
  options: CreatePaymentsServiceOptions = {}
): PaymentsServiceDependencies {
  validatePaymentsPersistenceOptions(options)

  const persistenceMode = options.persistenceMode ?? "database"
  const getRepository = persistenceMode === "database" ? undefined : options.getRepository
  const resolveRepositoryEffect = Effect.fn("payments.service.resolveRepository")(function* () {
    if (!getRepository) {
      return yield* createDefaultPaymentsRepositoryEffect()
    }

    return yield* Effect.tryPromise({
      try: () => Promise.resolve(getRepository()),
      catch: (cause) =>
        new PaymentsRepositoryError({
          cause,
          operation: "resolvePaymentsRepository",
        }),
    })
  })
  const runLifecycleTransactionEffect = (() => {
    switch (options.persistenceMode) {
      case undefined:
      case "database":
        return createPaymentsLifecycleTransactionRunner({
          mode: "database",
        })
      case "direct":
        return createPaymentsLifecycleTransactionRunner({
          auditService: options.audit ?? createAuditService(),
          mode: "direct",
          resolveRepositoryEffect,
        })
      case "custom-transaction":
        return createPaymentsLifecycleTransactionRunner({
          mode: "custom-transaction",
          runLifecycleTransactionEffect: options.runLifecycleTransactionEffect,
        })
    }
  })()

  return {
    createCheckoutSessionId: options.createCheckoutSessionId ?? createBillingCheckoutSessionId,
    createCustomerId: options.createCustomerId ?? createBillingCustomerId,
    createSubscriptionId: options.createSubscriptionId ?? createBillingSubscriptionId,
    now: options.now ?? (() => new Date()),
    packageName: options.packageName ?? "@repo/payments",
    resolveRepositoryEffect,
    runLifecycleTransactionEffect,
    stripe: options.stripe ?? createStripeBillingProvider(),
  }
}

type PaymentsPersistenceOptionsValidationInput = {
  readonly audit?: unknown
  readonly getRepository?: unknown
  readonly persistenceMode?: unknown
  readonly runLifecycleTransactionEffect?: unknown
}

function validatePaymentsPersistenceOptions(
  options: PaymentsPersistenceOptionsValidationInput
): void {
  const persistenceMode = options.persistenceMode

  switch (persistenceMode) {
    case undefined:
    case "database":
      if (
        options.audit !== undefined ||
        options.getRepository !== undefined ||
        options.runLifecycleTransactionEffect !== undefined
      ) {
        throw new TypeError(
          "Payments database persistence does not accept audit, repository, or lifecycle transaction runner overrides. Select direct or custom-transaction persistence explicitly."
        )
      }
      return
    case "direct":
      if (options.runLifecycleTransactionEffect !== undefined) {
        throw new TypeError(
          "Payments direct persistence does not accept a lifecycle transaction runner. Select custom-transaction persistence explicitly."
        )
      }
      if (options.getRepository !== undefined && typeof options.getRepository !== "function") {
        throw new TypeError(
          "Payments direct persistence getRepository must be a repository resolver function."
        )
      }
      return
    case "custom-transaction":
      if (options.audit !== undefined) {
        throw new TypeError(
          "Payments custom-transaction persistence does not accept an audit override. The lifecycle transaction runner must provide its transaction-scoped audit service."
        )
      }
      if (typeof options.runLifecycleTransactionEffect !== "function") {
        throw new TypeError(
          "Payments custom-transaction persistence requires runLifecycleTransactionEffect."
        )
      }
      if (typeof options.getRepository !== "function") {
        throw new TypeError(
          "Payments custom-transaction persistence requires getRepository for root reads and provider recovery outside lifecycle transactions."
        )
      }
      return
    default:
      throw new TypeError(`Unsupported Payments persistence mode: ${String(persistenceMode)}.`)
  }
}
