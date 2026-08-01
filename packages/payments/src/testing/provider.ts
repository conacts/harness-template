import { Effect } from "effect"

import type {
  StripeBillingProvider,
  StripeBillingWebhookEvent,
  StripeSubscriptionSnapshot,
} from "../provider.js"
import { paymentsTestDate } from "./types.js"

export function createFakeStripeBillingProvider(
  overrides: Partial<StripeBillingProvider> = {}
): StripeBillingProvider {
  return {
    constructWebhookEventEffect:
      overrides.constructWebhookEventEffect ??
      (() =>
        Effect.succeed({
          eventCreatedAt: paymentsTestDate,
          eventId: "evt_payments_test_unhandled",
          eventType: "invoice.created",
          kind: "unhandled",
        } satisfies StripeBillingWebhookEvent)),
    createCheckoutSessionEffect:
      overrides.createCheckoutSessionEffect ??
      (() =>
        Effect.succeed({
          expiresAt: new Date("2026-01-01T23:00:00.000Z"),
          providerCheckoutSessionId: "cs_payments_test",
          providerSubscriptionId: null,
          url: "https://checkout.stripe.test/cs_payments_test",
        })),
    createCustomerEffect:
      overrides.createCustomerEffect ??
      (() =>
        Effect.succeed({
          providerCustomerId: "cus_payments_test",
        })),
    getFixedMonthlyPriceId: overrides.getFixedMonthlyPriceId ?? (() => "price_payments_test"),
    retrieveSubscriptionEffect:
      overrides.retrieveSubscriptionEffect ??
      ((input) =>
        Effect.succeed(
          createFakeStripeSubscriptionSnapshot({
            providerSubscriptionId: input.providerSubscriptionId,
          })
        )),
  }
}

export function createFakeStripeSubscriptionSnapshot(
  overrides: Partial<StripeSubscriptionSnapshot> &
    Pick<StripeSubscriptionSnapshot, "providerSubscriptionId">
): StripeSubscriptionSnapshot {
  return {
    billingCustomerId: null,
    cancelAtPeriodEnd: false,
    canceledAt: null,
    currentPeriodEnd: new Date("2026-02-01T00:00:00.000Z"),
    currentPeriodStart: paymentsTestDate,
    metadataJson: null,
    organizationId: "org_payments_test",
    providerCustomerId: "cus_payments_test",
    providerPriceId: "price_payments_test",
    status: "active",
    trialEnd: null,
    trialStart: null,
    ...overrides,
  }
}
