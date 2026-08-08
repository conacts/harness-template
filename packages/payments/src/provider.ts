import type { Effect } from "effect"

import type { BillingMetadata, BillingSubscriptionStatus } from "./schema.js"
import type { PaymentsProviderError, PaymentsWebhookVerificationError } from "./errors.js"

export type StripePriceId = `price_${string}`
export type StripeWebhookSecret = `whsec_${string}`

export type StripeBillingProvider = {
  readonly constructWebhookEventEffect: (
    input: StripeWebhookEventInput
  ) => Effect.Effect<
    StripeBillingWebhookEvent,
    PaymentsProviderError | PaymentsWebhookVerificationError
  >
  readonly createCheckoutSessionEffect: (
    input: StripeCreateCheckoutSessionInput
  ) => Effect.Effect<StripeCheckoutSessionResult, PaymentsProviderError>
  readonly createCustomerEffect: (
    input: StripeCreateCustomerInput
  ) => Effect.Effect<StripeCustomerResult, PaymentsProviderError>
  readonly getFixedMonthlyPriceId: () => StripePriceId
  readonly retrieveSubscriptionEffect: (
    input: StripeRetrieveSubscriptionInput
  ) => Effect.Effect<StripeSubscriptionSnapshot, PaymentsProviderError>
}

export type StripeCreateCustomerInput = {
  readonly email?: string | null
  readonly idempotencyKey: string
  readonly name?: string | null
  readonly organizationId: string
}

export type StripeCustomerResult = {
  readonly providerCustomerId: string
}

export type StripeCreateCheckoutSessionInput = {
  readonly billingCheckoutSessionId: string
  readonly billingCustomerId: string
  readonly cancelUrl: string
  readonly expiresAt: Date
  readonly idempotencyKey: string
  readonly organizationId: string
  readonly priceId?: StripePriceId
  readonly providerCustomerId: string
  readonly successUrl: string
}

export type StripeCheckoutSessionResult = {
  readonly expiresAt: Date | null
  readonly providerCheckoutSessionId: string
  readonly providerSubscriptionId: string | null
  readonly url: string
}

export type StripeRetrieveSubscriptionInput = {
  readonly providerSubscriptionId: string
}

export type StripeSubscriptionSnapshot = {
  readonly billingCustomerId: string | null
  readonly cancelAtPeriodEnd: boolean
  readonly canceledAt: Date | null
  readonly currentPeriodEnd: Date | null
  readonly currentPeriodStart: Date | null
  readonly metadataJson: BillingMetadata | null
  readonly organizationId: string | null
  readonly providerCustomerId: string | null
  readonly providerPriceId: string | null
  readonly providerSubscriptionId: string
  readonly status: BillingSubscriptionStatus
  readonly trialEnd: Date | null
  readonly trialStart: Date | null
}

export type StripeWebhookEventInput = {
  readonly payload: string
  readonly signature: string
  readonly webhookSecret?: StripeWebhookSecret
}

export type StripeBillingWebhookEvent =
  | StripeCheckoutSessionCompletedWebhookEvent
  | StripeSubscriptionWebhookEvent
  | StripeUnhandledWebhookEvent

export type StripeCheckoutSessionCompletedWebhookEvent = {
  readonly checkoutSession: StripeCheckoutSessionWebhookSnapshot
  readonly eventCreatedAt: Date
  readonly eventId: string
  readonly eventType: "checkout.session.completed"
  readonly kind: "checkout_session_completed"
}

export type StripeSubscriptionWebhookEvent = {
  readonly eventCreatedAt: Date
  readonly eventId: string
  readonly eventType:
    | "customer.subscription.created"
    | "customer.subscription.deleted"
    | "customer.subscription.paused"
    | "customer.subscription.resumed"
    | "customer.subscription.updated"
  readonly kind: "subscription_updated"
  readonly subscription: StripeSubscriptionSnapshot
}

export type StripeUnhandledWebhookEvent = {
  readonly eventCreatedAt: Date
  readonly eventId: string
  readonly eventType: string
  readonly kind: "unhandled"
}

export type StripeCheckoutSessionWebhookSnapshot = {
  readonly billingCheckoutSessionId: string | null
  readonly billingCustomerId: string | null
  readonly completedAt: Date
  readonly metadataJson: BillingMetadata | null
  readonly organizationId: string | null
  readonly providerCheckoutSessionId: string
  readonly providerCustomerId: string | null
  readonly providerSubscriptionId: string | null
}
