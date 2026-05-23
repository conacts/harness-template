import { createAuditService, type AuditService } from "@repo/audit"
import { Effect } from "effect"

import type { BillingMetadata, BillingProvider } from "@repo/db/schema"

import type { PaymentsAuditContext } from "./audit/index.js"
import {
  recordBillingCheckoutCompletedAuditEffect,
  recordBillingCheckoutStartedAuditEffect,
  recordBillingCustomerCreatedAuditEffect,
  recordBillingSubscriptionUpdatedAuditEffect,
} from "./audit/index.js"
import {
  PaymentsInputError,
  PaymentsNotFoundError,
  PaymentsRepositoryError,
  type PaymentsServiceError,
} from "./errors.js"
import {
  createBillingCheckoutSessionId,
  createBillingCustomerId,
  createBillingSubscriptionId,
} from "./ids.js"
import {
  createDefaultPaymentsRepositoryEffect,
  type BillingCheckoutSessionRecord,
  type BillingCustomerRecord,
  type BillingSubscriptionRecord,
  type PaymentsRepository,
} from "./repository.js"
import { createStripeCheckoutSessionIdempotencyKey } from "./providers/stripe/idempotency.js"

export type PaymentsHealth = {
  readonly ok: true
  readonly packageName: string
}

export type CreateBillingCustomerRecordInput = {
  readonly email?: string | null
  readonly id?: string
  readonly metadataJson?: BillingMetadata | null
  readonly name?: string | null
  readonly organizationId: string
  readonly provider?: BillingProvider
  readonly providerCustomerId: string
} & PaymentsAuditContext

export type FindBillingCustomerByOrganizationInput = {
  readonly organizationId: string
  readonly provider?: BillingProvider
}

export type CreateCheckoutSessionRecordInput = {
  readonly billingCustomerId: string
  readonly cancelUrl: string
  readonly expiresAt?: Date | null
  readonly id?: string
  readonly idempotencyKey?: string | null
  readonly metadataJson?: BillingMetadata | null
  readonly mode: BillingCheckoutSessionRecord["mode"]
  readonly organizationId: string
  readonly provider?: BillingProvider
  readonly providerCheckoutSessionId?: string | null
  readonly successUrl: string
} & PaymentsAuditContext

export type MarkCheckoutSessionCompletedInput = {
  readonly checkoutSessionId: string
  readonly completedAt?: Date
  readonly metadataJson?: BillingMetadata | null
  readonly organizationId: string
  readonly providerCheckoutSessionId?: string | null
} & PaymentsAuditContext

export type UpsertSubscriptionSnapshotInput = {
  readonly billingCustomerId?: string | null
  readonly cancelAtPeriodEnd?: boolean
  readonly canceledAt?: Date | null
  readonly currentPeriodEnd?: Date | null
  readonly currentPeriodStart?: Date | null
  readonly id?: string
  readonly metadataJson?: BillingMetadata | null
  readonly organizationId: string
  readonly provider?: BillingProvider
  readonly providerPriceId?: string | null
  readonly providerSubscriptionId: string
  readonly status: BillingSubscriptionRecord["status"]
  readonly trialEnd?: Date | null
  readonly trialStart?: Date | null
} & PaymentsAuditContext

export type GetBillingStatusInput = {
  readonly organizationId: string
  readonly provider?: BillingProvider
}

export type BillingStatus = {
  readonly customer: BillingCustomerRecord | null
  readonly subscription: BillingSubscriptionRecord | null
}

export type PaymentsServiceEffect<T> = Effect.Effect<T, PaymentsServiceError>

export type PaymentsService = {
  readonly checkHealthEffect: () => Effect.Effect<PaymentsHealth>
  readonly createBillingCustomerRecordEffect: (
    input: CreateBillingCustomerRecordInput
  ) => PaymentsServiceEffect<BillingCustomerRecord>
  readonly createCheckoutSessionRecordEffect: (
    input: CreateCheckoutSessionRecordInput
  ) => PaymentsServiceEffect<BillingCheckoutSessionRecord>
  readonly findBillingCustomerByOrganizationEffect: (
    input: FindBillingCustomerByOrganizationInput
  ) => PaymentsServiceEffect<BillingCustomerRecord | null>
  readonly getBillingStatusEffect: (
    input: GetBillingStatusInput
  ) => PaymentsServiceEffect<BillingStatus>
  readonly markCheckoutSessionCompletedEffect: (
    input: MarkCheckoutSessionCompletedInput
  ) => PaymentsServiceEffect<BillingCheckoutSessionRecord>
  readonly upsertSubscriptionSnapshotEffect: (
    input: UpsertSubscriptionSnapshotInput
  ) => PaymentsServiceEffect<BillingSubscriptionRecord>
}

export type CreatePaymentsServiceOptions = {
  readonly audit?: AuditService
  readonly createCheckoutSessionId?: () => string
  readonly createCustomerId?: () => string
  readonly createSubscriptionId?: () => string
  readonly getRepository?: () => PaymentsRepository | Promise<PaymentsRepository>
  readonly now?: () => Date
  readonly packageName?: string
}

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

  const checkHealthEffect = Effect.fn("payments.service.checkHealth")(() =>
    Effect.succeed({
      ok: true,
      packageName,
    } satisfies PaymentsHealth)
  )

  const createBillingCustomerRecordEffect = Effect.fn("payments.service.createCustomer")(function* (
    input: CreateBillingCustomerRecordInput
  ) {
    const repository = yield* resolveRepositoryEffect()

    const customer = yield* repository.createBillingCustomerRecordEffect({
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
    })

    yield* recordBillingCustomerCreatedAuditEffect(auditService, {
      actor: input.actor,
      context: input.context,
      customer,
    })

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
      const repository = yield* resolveRepositoryEffect()
      const billingCheckoutSessionId = yield* normalizeRequiredTextEffect(
        "billingCheckoutSessionId",
        input.id ?? createCheckoutSessionId()
      )
      const organizationId = yield* normalizeRequiredTextEffect(
        "organizationId",
        input.organizationId
      )

      const checkoutSession = yield* repository.createCheckoutSessionRecordEffect({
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
      })

      yield* recordBillingCheckoutStartedAuditEffect(auditService, {
        actor: input.actor,
        checkoutSession,
        context: input.context,
      })

      return checkoutSession
    }
  )

  const markCheckoutSessionCompletedEffect = Effect.fn(
    "payments.service.markCheckoutSessionCompleted"
  )(function* (input: MarkCheckoutSessionCompletedInput) {
    const repository = yield* resolveRepositoryEffect()
    const checkoutSessionId = yield* normalizeRequiredTextEffect(
      "checkoutSessionId",
      input.checkoutSessionId
    )
    const record = yield* repository.markCheckoutSessionCompletedEffect({
      checkoutSessionId,
      completedAt: input.completedAt ?? now(),
      metadataJson: input.metadataJson,
      organizationId: yield* normalizeRequiredTextEffect("organizationId", input.organizationId),
      providerCheckoutSessionId: normalizeOptionalTextIfPresent(input.providerCheckoutSessionId),
    })

    if (!record) {
      return yield* Effect.fail(
        new PaymentsNotFoundError({
          resourceId: checkoutSessionId,
          resourceType: "checkout_session",
        })
      )
    }

    yield* recordBillingCheckoutCompletedAuditEffect(auditService, {
      actor: input.actor,
      checkoutSession: record,
      context: input.context,
    })

    return record
  })

  const upsertSubscriptionSnapshotEffect = Effect.fn("payments.service.upsertSubscription")(
    function* (input: UpsertSubscriptionSnapshotInput) {
      const repository = yield* resolveRepositoryEffect()

      const subscription = yield* repository.upsertSubscriptionSnapshotEffect({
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
      })

      yield* recordBillingSubscriptionUpdatedAuditEffect(auditService, {
        actor: input.actor,
        context: input.context,
        subscription,
      })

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

function normalizeRequiredTextEffect(
  field: string,
  value: string
): Effect.Effect<string, PaymentsInputError> {
  const normalized = value.trim()

  if (!normalized) {
    return Effect.fail(
      new PaymentsInputError({
        field,
        message: `${field} is required.`,
      })
    )
  }

  return Effect.succeed(normalized)
}

function normalizeRequiredUrlEffect(
  field: string,
  value: string
): Effect.Effect<string, PaymentsInputError> {
  return Effect.gen(function* () {
    const normalized = yield* normalizeRequiredTextEffect(field, value)

    try {
      return new URL(normalized).toString()
    } catch {
      return yield* Effect.fail(
        new PaymentsInputError({
          field,
          message: `${field} must be an absolute URL.`,
        })
      )
    }
  })
}

function normalizeOptionalText(value: string | null | undefined): string | null {
  const normalized = value?.trim()

  return normalized ? normalized : null
}

function normalizeOptionalTextIfPresent(
  value: string | null | undefined
): string | null | undefined {
  return value === undefined ? undefined : normalizeOptionalText(value)
}
