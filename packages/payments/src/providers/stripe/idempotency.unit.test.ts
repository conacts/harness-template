import { describe, expect, it } from "vitest"

import {
  createStripeCheckoutSessionIdempotencyKey,
  createStripeCustomerIdempotencyKey,
  createStripeSubscriptionMutationIdempotencyKey,
  StripeIdempotencyKeySegmentError,
} from "./idempotency.js"

describe("Stripe idempotency keys", () => {
  it("creates deterministic keys for provider mutations", () => {
    expect(
      createStripeCustomerIdempotencyKey({
        organizationId: "org_123",
      })
    ).toBe("harness:billing.customer.create:org_123")

    expect(
      createStripeCheckoutSessionIdempotencyKey({
        billingCheckoutSessionId: "billing_checkout_123",
        organizationId: "org_123",
      })
    ).toBe("harness:billing.checkout_session.create:org_123:billing_checkout_123")

    expect(
      createStripeSubscriptionMutationIdempotencyKey({
        mutationId: "change-plan",
        organizationId: "org_123",
        providerSubscriptionId: "sub_123",
      })
    ).toBe("harness:billing.subscription.mutate:org_123:sub_123:change-plan")
  })

  it("normalizes unsafe idempotency key segments", () => {
    expect(
      createStripeCheckoutSessionIdempotencyKey({
        billingCheckoutSessionId: " billing checkout 123 ",
        organizationId: "org/123",
      })
    ).toBe("harness:billing.checkout_session.create:org_123:billing_checkout_123")
  })

  it("fails loudly when a segment is empty after normalization", () => {
    expect(() =>
      createStripeCheckoutSessionIdempotencyKey({
        billingCheckoutSessionId: " ",
        organizationId: "org_123",
      })
    ).toThrow(StripeIdempotencyKeySegmentError)
  })
})
