import type { AuditService } from "@repo/audit"
import { Effect } from "effect"

import {
  PaymentsAuditRecordError,
  PaymentsProviderError,
  PaymentsRepositoryError,
  PaymentsWebhookVerificationError,
} from "../errors.js"
import {
  createBillingCheckoutSessionId,
  createBillingCustomerId,
  createBillingSubscriptionId,
} from "../ids.js"
import type { StripeBillingProvider } from "../provider.js"
import type { PaymentsRepository } from "../repository/types.js"
import { createDirectPaymentsLifecycleTransactionRunner } from "./transactions/direct.js"
import type { RunPaymentsLifecycleTransactionEffect } from "./transactions/types.js"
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

export type PaymentsRuntimeAdapters = {
  readonly createAuditService: () => AuditService
  readonly createDatabaseLifecycleTransactionRunner: () => RunPaymentsLifecycleTransactionEffect
  readonly createDefaultRepositoryEffect: () => Effect.Effect<
    PaymentsRepository,
    PaymentsRepositoryError
  >
  readonly createStripeBillingProvider: () => StripeBillingProvider
}

export function createPaymentsServiceDependencies(
  options: CreatePaymentsServiceOptions = {},
  runtimeAdapters?: PaymentsRuntimeAdapters
): PaymentsServiceDependencies {
  validatePaymentsPersistenceOptions(options)

  const persistenceMode = options.persistenceMode ?? "database"
  const getRepository = persistenceMode === "database" ? undefined : options.getRepository
  const resolveRepositoryEffect = Effect.fn("payments.service.resolveRepository")(function* () {
    if (!getRepository) {
      if (!runtimeAdapters) {
        return yield* unavailableRepositoryEffect("resolvePaymentsRepository")
      }

      return yield* runtimeAdapters.createDefaultRepositoryEffect()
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
        return (
          runtimeAdapters?.createDatabaseLifecycleTransactionRunner() ??
          createUnavailableLifecycleTransactionRunner()
        )
      case "direct":
        const auditService = options.audit ?? runtimeAdapters?.createAuditService()

        return auditService
          ? createDirectPaymentsLifecycleTransactionRunner({
              auditService,
              mode: "direct",
              resolveRepositoryEffect,
            })
          : createUnavailableAuditLifecycleTransactionRunner()
      case "custom-transaction":
        return options.runLifecycleTransactionEffect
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
    stripe:
      options.stripe ??
      runtimeAdapters?.createStripeBillingProvider() ??
      createUnavailableProvider(),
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

function unavailableRepositoryEffect(
  operation: string
): Effect.Effect<never, PaymentsRepositoryError> {
  return Effect.fail(
    new PaymentsRepositoryError({
      cause: new Error("Payments runtime adapter is unavailable."),
      operation,
    })
  )
}

function createUnavailableLifecycleTransactionRunner(): RunPaymentsLifecycleTransactionEffect {
  return () => unavailableRepositoryEffect("runPaymentsLifecycleTransaction")
}

function createUnavailableAuditLifecycleTransactionRunner(): RunPaymentsLifecycleTransactionEffect {
  return () =>
    Effect.fail(
      new PaymentsAuditRecordError({
        cause: new Error("Payments audit adapter is unavailable."),
      })
    )
}

function createUnavailableProvider(): StripeBillingProvider {
  const providerFailure = (operation: string) =>
    Effect.fail(
      new PaymentsProviderError({
        cause: new Error("Payments provider adapter is unavailable."),
        operation,
      })
    )

  return {
    constructWebhookEventEffect: () =>
      Effect.fail(
        new PaymentsWebhookVerificationError({
          cause: new Error("Payments provider adapter is unavailable."),
        })
      ),
    createCheckoutSessionEffect: () => providerFailure("stripe.checkout.sessions.create"),
    createCustomerEffect: () => providerFailure("stripe.customers.create"),
    getFixedMonthlyPriceId: () => {
      throw new TypeError(
        "Payments provider adapter is unavailable. Import the server runtime or inject a provider."
      )
    },
    retrieveSubscriptionEffect: () => providerFailure("stripe.subscriptions.retrieve"),
  }
}
