import { createAuditService } from "@repo/audit"
import { Effect } from "effect"

import {
  recordBillingCheckoutCompletedAuditEffect,
  recordBillingCheckoutStartedAuditEffect,
  recordBillingCustomerCreatedAuditEffect,
  recordBillingSubscriptionUpdatedAuditEffect,
} from "../audit/index.js"
import { PaymentsNotFoundError, PaymentsRepositoryError } from "../errors.js"
import {
  createBillingCheckoutSessionId,
  createBillingCustomerId,
  createBillingSubscriptionId,
} from "../ids.js"
import { createStripeCheckoutSessionIdempotencyKey } from "../providers/stripe/index.js"
import { createDefaultPaymentsRepositoryEffect } from "../repository/index.js"
import type {
  CreateBillingCustomerRecordInput as CreateBillingCustomerRepositoryRecordInput,
  CreateCheckoutSessionRecordInput as CreateCheckoutSessionRepositoryRecordInput,
  MarkCheckoutSessionCompletedRecordInput,
  PaymentsRepository,
  UpsertSubscriptionSnapshotRecordInput as UpsertSubscriptionSnapshotRepositoryInput,
} from "../repository/index.js"
import { createPaymentsLifecycleTransactionRunner } from "./transactions/index.js"
import type {
  BillingStatus,
  CreateBillingCustomerRecordInput,
  CreateCheckoutSessionRecordInput,
  CreatePaymentsServiceOptions,
  FindBillingCustomerByOrganizationInput,
  GetBillingStatusInput,
  MarkCheckoutSessionCompletedInput,
  PaymentsHealth,
  PaymentsService,
  UpsertSubscriptionSnapshotInput,
} from "./types.js"
import {
  normalizeOptionalText,
  normalizeOptionalTextIfPresent,
  normalizeRequiredTextEffect,
  normalizeRequiredUrlEffect,
} from "./validation.js"

export function createPaymentsService(options: CreatePaymentsServiceOptions = {}): PaymentsService {
  const createCheckoutSessionId = options.createCheckoutSessionId ?? createBillingCheckoutSessionId
  const createCustomerId = options.createCustomerId ?? createBillingCustomerId
  const createSubscriptionId = options.createSubscriptionId ?? createBillingSubscriptionId
  const auditService = options.audit ?? createAuditService()
  const getRepository = options.getRepository
  const now = options.now ?? (() => new Date())
  const packageName = options.packageName ?? "@repo/payments"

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
  const runLifecycleTransactionEffect = createPaymentsLifecycleTransactionRunner({
    auditService,
    resolveRepositoryEffect,
    useDefaultTransaction: !getRepository && !options.audit,
  })

  const checkHealthEffect = Effect.fn("payments.service.checkHealth")(() =>
    Effect.succeed({
      ok: true,
      packageName,
    } satisfies PaymentsHealth)
  )

  const createBillingCustomerRecordEffect = Effect.fn("payments.service.createCustomer")(function* (
    input: CreateBillingCustomerRecordInput
  ) {
    const createRecordInput = {
      email: normalizeOptionalText(input.email),
      id: yield* normalizeRequiredTextEffect("billingCustomerId", input.id ?? createCustomerId()),
      metadataJson: input.metadataJson,
      name: normalizeOptionalText(input.name),
      organizationId: yield* normalizeRequiredTextEffect("organizationId", input.organizationId),
      provider: input.provider ?? "stripe",
      providerCustomerId: yield* normalizeRequiredTextEffect(
        "providerCustomerId",
        input.providerCustomerId
      ),
      status: "active",
    } satisfies CreateBillingCustomerRepositoryRecordInput

    const customer = yield* runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const record = yield* repository.createBillingCustomerRecordEffect(createRecordInput)

        yield* recordBillingCustomerCreatedAuditEffect(auditService, {
          actor: input.actor,
          context: input.context,
          customer: record,
        })

        return record
      })
    )

    return customer
  })

  const findBillingCustomerByOrganizationEffect = Effect.fn(
    "payments.service.findCustomerByOrganization"
  )(function* (input: FindBillingCustomerByOrganizationInput) {
    const repository = yield* resolveRepositoryEffect()

    return yield* repository.findBillingCustomerByOrganizationEffect({
      organizationId: yield* normalizeRequiredTextEffect("organizationId", input.organizationId),
      provider: input.provider ?? "stripe",
      status: "active",
    })
  })

  const getBillingStatusEffect = Effect.fn("payments.service.getBillingStatus")(function* (
    input: GetBillingStatusInput
  ) {
    const repository = yield* resolveRepositoryEffect()
    const organizationId = yield* normalizeRequiredTextEffect(
      "organizationId",
      input.organizationId
    )
    const provider = input.provider ?? "stripe"
    const customer = yield* repository.findBillingCustomerByOrganizationEffect({
      organizationId,
      provider,
      status: "active",
    })
    const subscription = yield* repository.findBillingSubscriptionByOrganizationEffect({
      organizationId,
      provider,
    })

    return {
      customer,
      subscription,
    } satisfies BillingStatus
  })

  const createCheckoutSessionRecordEffect = Effect.fn("payments.service.createCheckoutSession")(
    function* (input: CreateCheckoutSessionRecordInput) {
      const billingCheckoutSessionId = yield* normalizeRequiredTextEffect(
        "billingCheckoutSessionId",
        input.id ?? createCheckoutSessionId()
      )
      const organizationId = yield* normalizeRequiredTextEffect(
        "organizationId",
        input.organizationId
      )
      const createRecordInput = {
        billingCustomerId: yield* normalizeRequiredTextEffect(
          "billingCustomerId",
          input.billingCustomerId
        ),
        cancelUrl: yield* normalizeRequiredUrlEffect("cancelUrl", input.cancelUrl),
        expiresAt: input.expiresAt,
        id: billingCheckoutSessionId,
        idempotencyKey:
          normalizeOptionalText(input.idempotencyKey) ??
          createStripeCheckoutSessionIdempotencyKey({
            billingCheckoutSessionId,
            organizationId,
          }),
        metadataJson: input.metadataJson,
        mode: input.mode,
        organizationId,
        provider: input.provider ?? "stripe",
        providerCheckoutSessionId: normalizeOptionalText(input.providerCheckoutSessionId),
        status: "pending",
        successUrl: yield* normalizeRequiredUrlEffect("successUrl", input.successUrl),
      } satisfies CreateCheckoutSessionRepositoryRecordInput

      const checkoutSession = yield* runLifecycleTransactionEffect(({ auditService, repository }) =>
        Effect.gen(function* () {
          const record = yield* repository.createCheckoutSessionRecordEffect(createRecordInput)

          yield* recordBillingCheckoutStartedAuditEffect(auditService, {
            actor: input.actor,
            checkoutSession: record,
            context: input.context,
          })

          return record
        })
      )

      return checkoutSession
    }
  )

  const markCheckoutSessionCompletedEffect = Effect.fn(
    "payments.service.markCheckoutSessionCompleted"
  )(function* (input: MarkCheckoutSessionCompletedInput) {
    const checkoutSessionId = yield* normalizeRequiredTextEffect(
      "checkoutSessionId",
      input.checkoutSessionId
    )
    const markCompletedInput = {
      checkoutSessionId,
      completedAt: input.completedAt ?? now(),
      metadataJson: input.metadataJson,
      organizationId: yield* normalizeRequiredTextEffect("organizationId", input.organizationId),
      providerCheckoutSessionId: normalizeOptionalTextIfPresent(input.providerCheckoutSessionId),
    } satisfies MarkCheckoutSessionCompletedRecordInput

    const record = yield* runLifecycleTransactionEffect(({ auditService, repository }) =>
      Effect.gen(function* () {
        const completed = yield* repository.markCheckoutSessionCompletedEffect(markCompletedInput)

        if (!completed) {
          return yield* Effect.fail(
            new PaymentsNotFoundError({
              resourceId: checkoutSessionId,
              resourceType: "checkout_session",
            })
          )
        }

        yield* recordBillingCheckoutCompletedAuditEffect(auditService, {
          actor: input.actor,
          checkoutSession: completed,
          context: input.context,
        })

        return completed
      })
    )

    return record
  })

  const upsertSubscriptionSnapshotEffect = Effect.fn("payments.service.upsertSubscription")(
    function* (input: UpsertSubscriptionSnapshotInput) {
      const upsertInput = {
        billingCustomerId: normalizeOptionalText(input.billingCustomerId),
        cancelAtPeriodEnd: input.cancelAtPeriodEnd,
        canceledAt: input.canceledAt,
        currentPeriodEnd: input.currentPeriodEnd,
        currentPeriodStart: input.currentPeriodStart,
        id: yield* normalizeRequiredTextEffect(
          "billingSubscriptionId",
          input.id ?? createSubscriptionId()
        ),
        metadataJson: input.metadataJson,
        organizationId: yield* normalizeRequiredTextEffect("organizationId", input.organizationId),
        provider: input.provider ?? "stripe",
        providerPriceId: normalizeOptionalText(input.providerPriceId),
        providerSubscriptionId: yield* normalizeRequiredTextEffect(
          "providerSubscriptionId",
          input.providerSubscriptionId
        ),
        status: input.status,
        trialEnd: input.trialEnd,
        trialStart: input.trialStart,
      } satisfies UpsertSubscriptionSnapshotRepositoryInput

      const subscription = yield* runLifecycleTransactionEffect(({ auditService, repository }) =>
        Effect.gen(function* () {
          const record = yield* repository.upsertSubscriptionSnapshotEffect(upsertInput)

          yield* recordBillingSubscriptionUpdatedAuditEffect(auditService, {
            actor: input.actor,
            context: input.context,
            subscription: record,
          })

          return record
        })
      )

      return subscription
    }
  )

  return {
    checkHealthEffect,
    createBillingCustomerRecordEffect,
    createCheckoutSessionRecordEffect,
    findBillingCustomerByOrganizationEffect,
    getBillingStatusEffect,
    markCheckoutSessionCompletedEffect,
    upsertSubscriptionSnapshotEffect,
  }
}
