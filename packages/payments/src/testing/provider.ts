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
          eventCreatedAt: new Date(paymentsTestDate.getTime()),
          eventId: "evt_payments_test_unhandled",
          eventType: "invoice.created",
          kind: "unhandled",
        } satisfies StripeBillingWebhookEvent)),
    createCheckoutSessionEffect:
      overrides.createCheckoutSessionEffect ??
      ((input) => {
        const providerCheckoutSessionId = `cs_${input.billingCheckoutSessionId}`

        return Effect.succeed({
          expiresAt: input.expiresAt,
          providerCheckoutSessionId,
          providerSubscriptionId: null,
          url: `https://checkout.stripe.test/${encodeURIComponent(providerCheckoutSessionId)}`,
        })
      }),
    createCustomerEffect:
      overrides.createCustomerEffect ??
      ((input) =>
        Effect.succeed({
          providerCustomerId: `cus_${input.organizationId}`,
        })),
    getFixedMonthlyPriceId: overrides.getFixedMonthlyPriceId ?? (() => "price_payments_test"),
    retrieveSubscriptionEffect:
      overrides.retrieveSubscriptionEffect ??
      ((input) =>
        Effect.succeed(
          createFakeStripeSubscriptionSnapshot({
            organizationId: null,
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
    currentPeriodStart: new Date(paymentsTestDate.getTime()),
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
