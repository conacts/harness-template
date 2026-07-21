import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import type { StripeWebhookSecret } from "../../env.js"
import { createStripeBillingProvider } from "./billing.js"
import { createStripeClient } from "./client.js"

describe("createStripeBillingProvider", () => {
  it("pins the provider Checkout expiration to the durable retry cutoff", async () => {
    const client = createStripeClient("sk_test_checkout_expiration")
    const createSession = vi.spyOn(client.checkout.sessions, "create").mockResolvedValue({
      expires_at: 1_779_489_000,
      id: "cs_test_expiration",
      subscription: null,
      url: "https://checkout.stripe.com/cs_test_expiration",
    } as never)
    const getFixedMonthlyPriceId = vi.fn(() => "price_test_reconfigured" as const)
    const provider = createStripeBillingProvider({
      getClient: () => client,
      getFixedMonthlyPriceId,
    })
    const expiresAt = new Date("2026-05-22T12:30:00.000Z")

    await Effect.runPromise(
      provider.createCheckoutSessionEffect({
        billingCheckoutSessionId: "billing_checkout_expiration",
        billingCustomerId: "billing_customer_expiration",
        cancelUrl: "https://example.com/cancel",
        expiresAt,
        idempotencyKey: "checkout-expiration-key",
        organizationId: "org_expiration",
        priceId: "price_test_persisted",
        providerCustomerId: "cus_test_expiration",
        successUrl: "https://example.com/success",
      })
    )

    expect(createSession).toHaveBeenCalledWith(
      expect.objectContaining({
        expires_at: Math.floor(expiresAt.getTime() / 1_000),
        line_items: [
          {
            price: "price_test_persisted",
            quantity: 1,
          },
        ],
      }),
      {
        idempotencyKey: "checkout-expiration-key",
      }
    )
    expect(getFixedMonthlyPriceId).not.toHaveBeenCalled()
  })

  it("verifies webhook payloads through Stripe's async verifier", async () => {
    const client = createStripeClient("sk_test_async_verifier")
    const payload = JSON.stringify({
      api_version: "2026-06-24.dahlia",
      created: 1_780_000_000,
      data: {
        object: {
          id: "cus_test_async",
          object: "customer",
        },
      },
      id: "evt_test_async",
      livemode: false,
      object: "event",
      pending_webhooks: 1,
      request: null,
      type: "customer.created",
    })
    const webhookSecret = "whsec_test_secret" satisfies StripeWebhookSecret
    const signature = client.webhooks.generateTestHeaderString({
      payload,
      secret: webhookSecret,
    })
    const constructEvent = vi.spyOn(client.webhooks, "constructEvent").mockImplementation(() => {
      throw new Error("sync verifier is unavailable in worker builds")
    })
    const constructEventAsync = vi.spyOn(client.webhooks, "constructEventAsync")
    const provider = createStripeBillingProvider({
      getClient: () => client,
      getWebhookSecret: () => webhookSecret,
    })

    const result = await Effect.runPromise(
      provider.constructWebhookEventEffect({
        payload,
        signature,
      })
    )

    expect(result).toMatchObject({
      eventId: "evt_test_async",
      eventType: "customer.created",
      kind: "unhandled",
    })
    expect(constructEvent).not.toHaveBeenCalled()
    expect(constructEventAsync).toHaveBeenCalledWith(payload, signature, webhookSecret)
  })
})
