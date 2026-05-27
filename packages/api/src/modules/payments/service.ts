import type { AccessPermissionGrant } from "@repo/access"
import type { AuditActor } from "@repo/audit"
import type { ApiActorContext } from "@repo/auth"
import {
  createPaymentsService,
  type BillingCheckoutSessionRecord,
  type BillingCustomerRecord,
  type BillingStatus,
  type BillingSubscriptionRecord,
  type PaymentsAccessAuthorizationInput,
  type PaymentsService,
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
} from "./schemas.js"

export type PaymentsApiServiceEffect<T> = Effect.Effect<T, PaymentsApiServiceError>

export type PaymentsApiService = {
  readonly createCheckoutSessionEffect: (
    actor: ApiActorContext,
    input: CreateBillingCheckoutSessionRequest
  ) => PaymentsApiServiceEffect<BillingCheckoutSessionResponse>
  readonly getBillingStatusEffect: (
    actor: ApiActorContext,
    query: BillingStatusQuery
  ) => PaymentsApiServiceEffect<BillingStatusResponse>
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
  }
}

const createCheckoutSessionEffect = Effect.fn("api.payments.service.createCheckoutSession")(
  function* (
    payments: PaymentsService,
    actor: ApiActorContext,
    input: CreateBillingCheckoutSessionRequest
  ) {
    yield* assertOrganizationAccessEffect(actor, input.organizationId)

    const checkoutSession = yield* payments.createCheckoutSessionRecordEffect({
      actor: createAuditActor(actor),
      authorization: createPaymentsAuthorization(actor),
      billingCustomerId: input.billingCustomerId,
      cancelUrl: input.cancelUrl,
      idempotencyKey: input.idempotencyKey,
      mode: input.mode,
      organizationId: input.organizationId,
      successUrl: input.successUrl,
    })

    return serializeBillingCheckoutSession(checkoutSession)
  }
)

const getBillingStatusEffect = Effect.fn("api.payments.service.getBillingStatus")(function* (
  payments: PaymentsService,
  actor: ApiActorContext,
  query: BillingStatusQuery
) {
  yield* assertOrganizationAccessEffect(actor, query.organizationId)

  const status = yield* payments.getBillingStatusEffect({
    authorization: createPaymentsAuthorization(actor),
    organizationId: query.organizationId,
  })

  return serializeBillingStatus(status)
})

const assertOrganizationAccessEffect = Effect.fn("api.payments.service.assertOrganizationAccess")(
  function* (actor: ApiActorContext, organizationId: string) {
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

function createPaymentsAuthorization(actor: ApiActorContext): PaymentsAccessAuthorizationInput {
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
  checkoutSession: BillingCheckoutSessionRecord
): BillingCheckoutSessionResponse {
  return {
    billingCustomerId: checkoutSession.billingCustomerId,
    cancelUrl: checkoutSession.cancelUrl,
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
