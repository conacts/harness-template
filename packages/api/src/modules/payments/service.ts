import type { AccessPermissionGrant } from "@repo/access"
import type { AuditActor } from "@repo/audit"
import type { ApiActorContext, ProductActorContext } from "@repo/auth"
import {
  createPaymentsService,
  type BillingCheckoutSessionRecord,
  type BillingCustomerRecord,
  type HostedCheckoutSessionResult,
  type BillingStatus,
  type BillingSubscriptionRecord,
  type PaymentsAccessAuthorizationInput,
  type PaymentsService,
  type StripeWebhookSyncResult,
} from "@repo/payments"
import { Effect } from "effect"

import { PaymentsOrganizationForbiddenError, type PaymentsApiServiceError } from "./errors.js"
import type {
  BillingCheckoutSessionResponse,
  BillingCustomerResponse,
  BillingStatusQuery,
  BillingStatusResponse,
  BillingSubscriptionResponse,
  CreateBillingCheckoutSessionRequest,
  StripeWebhookSyncResponse,
} from "./schemas.js"

export type PaymentsApiServiceEffect<T> = Effect.Effect<T, PaymentsApiServiceError>

export type PaymentsApiService = {
  readonly createCheckoutSessionEffect: (
    actor: ApiActorContext,
    input: CreateBillingCheckoutSessionRequest
  ) => PaymentsApiServiceEffect<BillingCheckoutSessionResponse>
  readonly getBillingStatusEffect: (
    actor: ProductActorContext,
    query: BillingStatusQuery
  ) => PaymentsApiServiceEffect<BillingStatusResponse>
  readonly syncStripeWebhookEffect: (input: {
    readonly payload: string
    readonly signature: string
  }) => PaymentsApiServiceEffect<StripeWebhookSyncResponse>
}

export type CreatePaymentsApiServiceOptions = {
  readonly payments?: PaymentsService
}

export function createPaymentsApiService(
  options: CreatePaymentsApiServiceOptions = {}
): PaymentsApiService {
  const payments = options.payments ?? createPaymentsService()

  return {
    createCheckoutSessionEffect: (actor, input) =>
      createCheckoutSessionEffect(payments, actor, input),
    getBillingStatusEffect: (actor, query) => getBillingStatusEffect(payments, actor, query),
    syncStripeWebhookEffect: (input) => syncStripeWebhookEffect(payments, input),
  }
}

const createCheckoutSessionEffect = Effect.fn("api.payments.service.createCheckoutSession")(
  function* (
    payments: PaymentsService,
    actor: ApiActorContext,
    input: CreateBillingCheckoutSessionRequest
  ) {
    yield* assertOrganizationAccessEffect(actor, input.organizationId)

    const result = yield* payments.createHostedCheckoutSessionEffect({
      actor: createAuditActor(actor),
      authorization: createPaymentsAuthorization(actor),
      cancelUrl: input.cancelUrl,
      customerEmail: input.customerEmail,
      customerName: input.customerName,
      organizationId: input.organizationId,
      successUrl: input.successUrl,
    })

    return serializeHostedCheckoutSession(result)
  }
)

const getBillingStatusEffect = Effect.fn("api.payments.service.getBillingStatus")(function* (
  payments: PaymentsService,
  actor: ProductActorContext,
  query: BillingStatusQuery
) {
  yield* assertOrganizationAccessEffect(actor, query.organizationId)

  const status = yield* payments.getBillingStatusEffect({
    authorization: createPaymentsAuthorization(actor),
    organizationId: query.organizationId,
  })

  return serializeBillingStatus(status)
})

const syncStripeWebhookEffect = Effect.fn("api.payments.service.syncStripeWebhook")(function* (
  payments: PaymentsService,
  input: {
    readonly payload: string
    readonly signature: string
  }
) {
  const result = yield* payments.syncStripeWebhookEventEffect(input)

  return serializeStripeWebhookSync(result)
})

const assertOrganizationAccessEffect = Effect.fn("api.payments.service.assertOrganizationAccess")(
  function* (actor: ProductActorContext, organizationId: string) {
    if (actor.organizationId !== organizationId) {
      return yield* Effect.fail(
        new PaymentsOrganizationForbiddenError({
          actorOrganizationId: actor.organizationId,
          organizationId,
        })
      )
    }
  }
)

function createAuditActor(actor: ApiActorContext): AuditActor {
  return {
    id: actor.apiKeyId,
    type: actor.actorType,
  }
}

function createPaymentsAuthorization(actor: ProductActorContext): PaymentsAccessAuthorizationInput {
  if (actor.actorType === "user") {
    return {
      actor: {
        organizationId: actor.organizationId,
        type: "user",
        userId: actor.userId,
      },
      permissionGrants: [
        ...createAccessPermissionGrants(actor.permissions),
        // The browser route has already verified organization:read for this
        // active membership. Keep that policy bridge local to the session
        // adapter instead of expanding Better Auth's generic permission map.
        { permissions: ["read"], resource: "billing_status" },
      ],
    }
  }

  return {
    actor: {
      apiKeyId: actor.apiKeyId,
      configId: actor.configId,
      environment: actor.environment,
      organizationId: actor.organizationId,
      type: "api_key",
    },
    permissionGrants: createAccessPermissionGrants(actor.permissions),
  }
}

function createAccessPermissionGrants(
  permissions: ApiActorContext["permissions"]
): readonly AccessPermissionGrant[] {
  return Object.entries(permissions)
    .map(([resource, actions]) => ({
      permissions: [...new Set(actions)].sort(),
      resource,
    }))
    .sort((left, right) => left.resource.localeCompare(right.resource))
}

function serializeBillingStatus(status: BillingStatus): BillingStatusResponse {
  return {
    access: status.access,
    customer: status.customer ? serializeBillingCustomer(status.customer) : null,
    subscription: status.subscription ? serializeBillingSubscription(status.subscription) : null,
  }
}

function serializeBillingCustomer(customer: BillingCustomerRecord): BillingCustomerResponse {
  return {
    createdAt: customer.createdAt.toISOString(),
    email: customer.email,
    id: customer.id,
    name: customer.name,
    organizationId: customer.organizationId,
    provider: customer.provider,
    providerCustomerId: customer.providerCustomerId,
    status: customer.status,
    updatedAt: customer.updatedAt.toISOString(),
  }
}

function serializeBillingCheckoutSession(
  checkoutSession: BillingCheckoutSessionRecord,
  checkoutUrl: string | null = null
): BillingCheckoutSessionResponse {
  return {
    billingCustomerId: checkoutSession.billingCustomerId,
    cancelUrl: checkoutSession.cancelUrl,
    checkoutUrl,
    completedAt: checkoutSession.completedAt?.toISOString() ?? null,
    createdAt: checkoutSession.createdAt.toISOString(),
    expiresAt: checkoutSession.expiresAt?.toISOString() ?? null,
    id: checkoutSession.id,
    idempotencyKey: checkoutSession.idempotencyKey,
    mode: checkoutSession.mode,
    organizationId: checkoutSession.organizationId,
    provider: checkoutSession.provider,
    providerCheckoutSessionId: checkoutSession.providerCheckoutSessionId,
    status: checkoutSession.status,
    successUrl: checkoutSession.successUrl,
    updatedAt: checkoutSession.updatedAt.toISOString(),
  }
}

function serializeHostedCheckoutSession(
  result: HostedCheckoutSessionResult
): BillingCheckoutSessionResponse {
  return serializeBillingCheckoutSession(result.checkoutSession, result.provider.url)
}

function serializeStripeWebhookSync(result: StripeWebhookSyncResult): StripeWebhookSyncResponse {
  return {
    eventId: result.eventId,
    eventType: result.eventType,
    handled: result.handled,
    received: result.received,
  }
}

function serializeBillingSubscription(
  subscription: BillingSubscriptionRecord
): BillingSubscriptionResponse {
  return {
    billingCustomerId: subscription.billingCustomerId,
    cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
    canceledAt: subscription.canceledAt?.toISOString() ?? null,
    createdAt: subscription.createdAt.toISOString(),
    currentPeriodEnd: subscription.currentPeriodEnd?.toISOString() ?? null,
    currentPeriodStart: subscription.currentPeriodStart?.toISOString() ?? null,
    id: subscription.id,
    organizationId: subscription.organizationId,
    provider: subscription.provider,
    providerPriceId: subscription.providerPriceId,
    providerSubscriptionId: subscription.providerSubscriptionId,
    status: subscription.status,
    trialEnd: subscription.trialEnd?.toISOString() ?? null,
    trialStart: subscription.trialStart?.toISOString() ?? null,
    updatedAt: subscription.updatedAt.toISOString(),
  }
}
