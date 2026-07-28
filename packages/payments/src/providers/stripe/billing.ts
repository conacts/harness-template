import { Effect } from "effect"

import type { BillingMetadata, BillingSubscriptionStatus } from "@repo/db/schema"

import {
  getStripeFixedMonthlyPriceId,
  getStripeWebhookSecret,
  type StripePriceId,
  type StripeWebhookSecret,
} from "../../env.js"
import { PaymentsProviderError, PaymentsWebhookVerificationError } from "../../errors.js"
import { getStripeClient, Stripe } from "./client.js"

export const stripeBillingMetadataKeys = {
  billingCheckoutSessionId: "harness_billing_checkout_session_id",
  billingCustomerId: "harness_billing_customer_id",
  organizationId: "harness_organization_id",
} as const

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

export type StripeBillingClient = {
  readonly checkout: {
    readonly sessions: {
      readonly create: Stripe["checkout"]["sessions"]["create"]
    }
  }
  readonly customers: {
    readonly create: Stripe["customers"]["create"]
  }
  readonly subscriptions: {
    readonly retrieve: Stripe["subscriptions"]["retrieve"]
  }
  readonly webhooks: {
    readonly constructEventAsync: Stripe["webhooks"]["constructEventAsync"]
  }
}

export type CreateStripeBillingProviderOptions = {
  readonly getClient?: () => StripeBillingClient
  readonly getFixedMonthlyPriceId?: () => StripePriceId
  readonly getWebhookSecret?: () => StripeWebhookSecret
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

const handledStripeBillingWebhookEventTypes = [
  "checkout.session.completed",
  "customer.subscription.created",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "customer.subscription.updated",
] as const

type HandledStripeBillingWebhookEvent = Extract<
  Stripe.Event,
  { readonly type: (typeof handledStripeBillingWebhookEventTypes)[number] }
>

const handledStripeBillingWebhookEventTypeSet: ReadonlySet<string> = new Set(
  handledStripeBillingWebhookEventTypes
)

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

export function createStripeBillingProvider(
  options: CreateStripeBillingProviderOptions = {}
): StripeBillingProvider {
  const getClient = options.getClient ?? getStripeClient
  const getFixedMonthlyPriceId = options.getFixedMonthlyPriceId ?? getStripeFixedMonthlyPriceId
  const getWebhookSecret = options.getWebhookSecret ?? getStripeWebhookSecret

  const createCustomerEffect = Effect.fn("payments.stripe.createCustomer")(function* (
    input: StripeCreateCustomerInput
  ) {
    const customer = yield* Effect.tryPromise({
      try: () =>
        getClient().customers.create(
          {
            email: input.email ?? undefined,
            metadata: createStripeBillingMetadata({
              organizationId: input.organizationId,
            }),
            name: input.name ?? undefined,
          },
          {
            idempotencyKey: input.idempotencyKey,
          }
        ),
      catch: (cause) =>
        createStripeProviderError({
          cause,
          operation: "stripe.customers.create",
        }),
    })

    return {
      providerCustomerId: customer.id,
    } satisfies StripeCustomerResult
  })

  const createCheckoutSessionEffect = Effect.fn("payments.stripe.createCheckoutSession")(function* (
    input: StripeCreateCheckoutSessionInput
  ) {
    const priceId = input.priceId ?? getFixedMonthlyPriceId()
    const metadata = createStripeBillingMetadata({
      billingCheckoutSessionId: input.billingCheckoutSessionId,
      billingCustomerId: input.billingCustomerId,
      organizationId: input.organizationId,
    })
    const session = yield* Effect.tryPromise({
      try: () =>
        getClient().checkout.sessions.create(
          {
            cancel_url: input.cancelUrl,
            client_reference_id: input.billingCheckoutSessionId,
            customer: input.providerCustomerId,
            expires_at: Math.floor(input.expiresAt.getTime() / 1_000),
            line_items: [
              {
                price: priceId,
                quantity: 1,
              },
            ],
            metadata,
            mode: "subscription",
            subscription_data: {
              metadata,
            },
            success_url: input.successUrl,
          },
          {
            idempotencyKey: input.idempotencyKey,
          }
        ),
      catch: (cause) =>
        createStripeProviderError({
          cause,
          operation: "stripe.checkout.sessions.create",
        }),
    })

    if (session.url === null || session.url.length === 0) {
      return yield* Effect.fail(
        createStripeProviderError({
          cause: new Error("Stripe hosted Checkout Session did not include a URL."),
          operation: "stripe.checkout.sessions.create",
        })
      )
    }

    return {
      expiresAt: unixSecondsToDate(session.expires_at),
      providerCheckoutSessionId: session.id,
      providerSubscriptionId: getStripeResourceId(session.subscription),
      url: session.url,
    } satisfies StripeCheckoutSessionResult
  })

  const retrieveSubscriptionEffect = Effect.fn("payments.stripe.retrieveSubscription")(function* (
    input: StripeRetrieveSubscriptionInput
  ) {
    const subscription = yield* Effect.tryPromise({
      try: () =>
        getClient().subscriptions.retrieve(input.providerSubscriptionId, {
          expand: ["items.data.price"],
        }),
      catch: (cause) =>
        createStripeProviderError({
          cause,
          operation: "stripe.subscriptions.retrieve",
        }),
    })

    return normalizeStripeSubscription(subscription)
  })

  const constructWebhookEventEffect = Effect.fn("payments.stripe.constructWebhookEvent")(function* (
    input: StripeWebhookEventInput
  ) {
    const webhookSecret = input.webhookSecret ?? getWebhookSecret()
    const event = yield* Effect.tryPromise({
      try: () =>
        getClient().webhooks.constructEventAsync(input.payload, input.signature, webhookSecret),
      catch: (cause) =>
        new PaymentsWebhookVerificationError({
          cause,
        }),
    })

    return normalizeStripeWebhookEvent(event)
  })

  return {
    constructWebhookEventEffect,
    createCheckoutSessionEffect,
    createCustomerEffect,
    getFixedMonthlyPriceId,
    retrieveSubscriptionEffect,
  }
}

function createStripeBillingMetadata(input: {
  readonly billingCheckoutSessionId?: string
  readonly billingCustomerId?: string
  readonly organizationId: string
}): Record<string, string> {
  return {
    ...(input.billingCheckoutSessionId !== undefined && input.billingCheckoutSessionId.length > 0
      ? {
          [stripeBillingMetadataKeys.billingCheckoutSessionId]: input.billingCheckoutSessionId,
        }
      : {}),
    ...(input.billingCustomerId !== undefined && input.billingCustomerId.length > 0
      ? {
          [stripeBillingMetadataKeys.billingCustomerId]: input.billingCustomerId,
        }
      : {}),
    [stripeBillingMetadataKeys.organizationId]: input.organizationId,
  }
}

function normalizeStripeWebhookEvent(event: Stripe.Event): StripeBillingWebhookEvent {
  if (!isHandledStripeBillingWebhookEvent(event)) {
    return {
      eventCreatedAt: unixSecondsToDate(event.created) ?? new Date(0),
      eventId: event.id,
      eventType: event.type,
      kind: "unhandled",
    }
  }

  switch (event.type) {
    case "checkout.session.completed":
      return {
        checkoutSession: normalizeCheckoutSession(event.data.object, event.created),
        eventCreatedAt: unixSecondsToDate(event.created) ?? new Date(0),
        eventId: event.id,
        eventType: event.type,
        kind: "checkout_session_completed",
      }
    case "customer.subscription.created":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed":
    case "customer.subscription.updated":
      return {
        eventCreatedAt: unixSecondsToDate(event.created) ?? new Date(0),
        eventId: event.id,
        eventType: event.type,
        kind: "subscription_updated",
        subscription: normalizeStripeSubscription(event.data.object),
      }
  }
}

function isHandledStripeBillingWebhookEvent(
  event: Stripe.Event
): event is HandledStripeBillingWebhookEvent {
  return handledStripeBillingWebhookEventTypeSet.has(event.type)
}

function normalizeCheckoutSession(
  session: Stripe.Checkout.Session,
  eventCreatedAtSeconds: number
): StripeCheckoutSessionWebhookSnapshot {
  const metadata = session.metadata ?? {}

  return {
    billingCheckoutSessionId:
      metadata[stripeBillingMetadataKeys.billingCheckoutSessionId] ?? session.client_reference_id,
    billingCustomerId: metadata[stripeBillingMetadataKeys.billingCustomerId] ?? null,
    completedAt: unixSecondsToDate(eventCreatedAtSeconds) ?? new Date(0),
    metadataJson: normalizeStripeMetadata(metadata),
    organizationId: metadata[stripeBillingMetadataKeys.organizationId] ?? null,
    providerCheckoutSessionId: session.id,
    providerCustomerId: getStripeResourceId(session.customer),
    providerSubscriptionId: getStripeResourceId(session.subscription),
  }
}

function normalizeStripeSubscription(
  subscription: Stripe.Subscription
): StripeSubscriptionSnapshot {
  const metadata = subscription.metadata
  const firstItem = subscription.items.data[0]

  return {
    billingCustomerId: metadata[stripeBillingMetadataKeys.billingCustomerId] ?? null,
    cancelAtPeriodEnd: subscription.cancel_at_period_end,
    canceledAt: unixSecondsToDate(subscription.canceled_at),
    currentPeriodEnd: unixSecondsToDate(firstItem?.current_period_end),
    currentPeriodStart: unixSecondsToDate(firstItem?.current_period_start),
    metadataJson: normalizeStripeMetadata(metadata),
    organizationId: metadata[stripeBillingMetadataKeys.organizationId] ?? null,
    providerCustomerId: getStripeResourceId(subscription.customer),
    providerPriceId: firstItem?.price.id ?? null,
    providerSubscriptionId: subscription.id,
    status: normalizeStripeSubscriptionStatus(subscription.status),
    trialEnd: unixSecondsToDate(subscription.trial_end),
    trialStart: unixSecondsToDate(subscription.trial_start),
  }
}

function normalizeStripeSubscriptionStatus(
  status: Stripe.Subscription.Status
): BillingSubscriptionStatus {
  switch (status) {
    case "active":
    case "canceled":
    case "incomplete":
    case "incomplete_expired":
    case "past_due":
    case "paused":
    case "trialing":
    case "unpaid":
      return status
  }
}

function unixSecondsToDate(seconds: number | null | undefined): Date | null {
  if (typeof seconds !== "number") {
    return null
  }

  return new Date(seconds * 1000)
}

function normalizeStripeMetadata(
  metadata: Stripe.Metadata | null | undefined
): BillingMetadata | null {
  if (!metadata || Object.keys(metadata).length === 0) {
    return null
  }

  return metadata
}

function getStripeResourceId(resource: string | { readonly id: string } | null): string | null {
  if (typeof resource === "string") {
    return resource
  }

  return resource?.id ?? null
}

function createStripeProviderError(input: {
  readonly cause: unknown
  readonly operation: string
}): PaymentsProviderError {
  return new PaymentsProviderError({
    cause: input.cause,
    operation: input.operation,
    providerCode: getStripeProviderCode(input.cause),
  })
}

function getStripeProviderCode(cause: unknown): string | null {
  if (!(cause instanceof Stripe.errors.StripeError)) {
    return null
  }

  const code = cause.code

  if (typeof code !== "string" || code.length === 0) {
    return null
  }

  return code
}
