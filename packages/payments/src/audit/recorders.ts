import type { AuditActor, AuditContext, AuditService } from "@repo/audit"
import { Effect } from "effect"

import { PaymentsAuditRecordError } from "../errors.js"
import type {
  BillingCheckoutSessionRecord,
  BillingCustomerRecord,
  BillingSubscriptionRecord,
} from "../repository.js"
import { paymentsAuditActions } from "./actions.js"

export type PaymentsAuditContext = {
  readonly actor?: AuditActor
  readonly context?: AuditContext
}

function resolvePaymentsAuditActor(input: PaymentsAuditContext): AuditActor {
  return (
    input.actor ?? {
      type: "system",
    }
  )
}

export function recordBillingCustomerCreatedAuditEffect(
  auditService: AuditService,
  input: PaymentsAuditContext & {
    readonly customer: BillingCustomerRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: paymentsAuditActions.customerCreated,
      actor: resolvePaymentsAuditActor(input),
      context: input.context,
      metadata: {
        provider: input.customer.provider,
        providerCustomerId: input.customer.providerCustomerId,
        status: input.customer.status,
      },
      occurredAt: input.customer.createdAt,
      organizationId: input.customer.organizationId,
      outcome: "success",
      resource: {
        id: input.customer.id,
        type: "billing_customer",
      },
    })
    .pipe(Effect.mapError((cause) => new PaymentsAuditRecordError({ cause })))
}

export function recordBillingCheckoutStartedAuditEffect(
  auditService: AuditService,
  input: PaymentsAuditContext & {
    readonly checkoutSession: BillingCheckoutSessionRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: paymentsAuditActions.checkoutStarted,
      actor: resolvePaymentsAuditActor(input),
      context: mergeAuditContext(input.context, {
        idempotencyKey: input.checkoutSession.idempotencyKey,
      }),
      metadata: {
        billingCustomerId: input.checkoutSession.billingCustomerId,
        mode: input.checkoutSession.mode,
        provider: input.checkoutSession.provider,
        providerCheckoutSessionId: input.checkoutSession.providerCheckoutSessionId,
        status: input.checkoutSession.status,
      },
      occurredAt: input.checkoutSession.createdAt,
      organizationId: input.checkoutSession.organizationId,
      outcome: "success",
      resource: {
        id: input.checkoutSession.id,
        type: "billing_checkout_session",
      },
      target: {
        id: input.checkoutSession.billingCustomerId,
        type: "billing_customer",
      },
    })
    .pipe(Effect.mapError((cause) => new PaymentsAuditRecordError({ cause })))
}

export function recordBillingCheckoutCompletedAuditEffect(
  auditService: AuditService,
  input: PaymentsAuditContext & {
    readonly checkoutSession: BillingCheckoutSessionRecord
  }
) {
  return auditService
    .recordAuditEventEffect({
      action: paymentsAuditActions.checkoutCompleted,
      actor: resolvePaymentsAuditActor(input),
      context: mergeAuditContext(input.context, {
        idempotencyKey: input.checkoutSession.idempotencyKey,
      }),
      metadata: {
        billingCustomerId: input.checkoutSession.billingCustomerId,
        mode: input.checkoutSession.mode,
        provider: input.checkoutSession.provider,
        providerCheckoutSessionId: input.checkoutSession.providerCheckoutSessionId,
        status: input.checkoutSession.status,
      },
      occurredAt: input.checkoutSession.completedAt ?? input.checkoutSession.updatedAt,
      organizationId: input.checkoutSession.organizationId,
      outcome: "success",
      resource: {
        id: input.checkoutSession.id,
        type: "billing_checkout_session",
      },
      target: {
        id: input.checkoutSession.billingCustomerId,
        type: "billing_customer",
      },
    })
    .pipe(Effect.mapError((cause) => new PaymentsAuditRecordError({ cause })))
}

export function recordBillingSubscriptionUpdatedAuditEffect(
  auditService: AuditService,
  input: PaymentsAuditContext & {
    readonly subscription: BillingSubscriptionRecord
  }
) {
  return Effect.gen(function* () {
    const existing = yield* findBillingSubscriptionUpdatedAuditByIdempotencyKeyEffect(
      auditService,
      input
    )

    if (existing) {
      return existing
    }

    return yield* auditService
      .recordAuditEventEffect({
        action: paymentsAuditActions.subscriptionUpdated,
        actor: resolvePaymentsAuditActor(input),
        context: input.context,
        metadata: {
          billingCustomerId: input.subscription.billingCustomerId,
          cancelAtPeriodEnd: input.subscription.cancelAtPeriodEnd,
          provider: input.subscription.provider,
          providerPriceId: input.subscription.providerPriceId,
          providerSubscriptionId: input.subscription.providerSubscriptionId,
          status: input.subscription.status,
        },
        occurredAt: input.subscription.updatedAt,
        organizationId: input.subscription.organizationId,
        outcome: "success",
        resource: {
          id: input.subscription.id,
          type: "billing_subscription",
        },
        target:
          input.subscription.billingCustomerId !== null &&
          input.subscription.billingCustomerId.length > 0
            ? {
                id: input.subscription.billingCustomerId,
                type: "billing_customer",
              }
            : undefined,
      })
      .pipe(Effect.mapError((cause) => new PaymentsAuditRecordError({ cause })))
  })
}

export function findBillingSubscriptionUpdatedAuditByIdempotencyKeyEffect(
  auditService: AuditService,
  input: PaymentsAuditContext & {
    readonly subscription: BillingSubscriptionRecord
  }
) {
  const idempotencyKey = input.context?.idempotencyKey

  if (idempotencyKey === null || idempotencyKey === undefined) {
    return Effect.succeed(null)
  }

  return auditService
    .listAuditEventsEffect({
      action: paymentsAuditActions.subscriptionUpdated,
      idempotencyKey,
      limit: 1,
      organizationId: input.subscription.organizationId,
      resource: {
        id: input.subscription.id,
        type: "billing_subscription",
      },
    })
    .pipe(
      Effect.map((events) => events[0] ?? null),
      Effect.mapError((cause) => new PaymentsAuditRecordError({ cause }))
    )
}

function mergeAuditContext(
  context: AuditContext | undefined,
  additions: AuditContext
): AuditContext | undefined {
  const merged = {
    ...context,
    ...Object.fromEntries(
      Object.entries(additions).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string"
      )
    ),
  } satisfies AuditContext

  return Object.values(merged).some((value) => typeof value === "string") ? merged : undefined
}
