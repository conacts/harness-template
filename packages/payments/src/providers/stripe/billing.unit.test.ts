import { Cause, Effect, Exit } from "effect"
import { describe, expect, it, vi } from "vitest"

import type { StripeWebhookSecret } from "../../env.js"
import { PaymentsProviderError, PaymentsWebhookVerificationError } from "../../errors.js"
import { createStripeBillingProvider } from "./billing.js"
import { createStripeClient, Stripe } from "./client.js"

const sensitiveValues = [
  "sk_test_har148_provider_must_not_log",
  "4242424242424242",
  "whsec_har148_webhook_must_not_log",
  "Bearer har148_provider_must_not_log",
  '{"secret":"har148_provider_body_must_not_log"}',
] as const

describe("createStripeBillingProvider", () => {
  it("pins the provider Checkout expiration to the durable retry cutoff", async () => {
    const client = createStripeClient("sk_test_checkout_expiration")
    const createSession = vi
      .spyOn(client.checkout.sessions, "create")
      .mockRejectedValue(new Error("Stop after capturing the provider request."))
    const getFixedMonthlyPriceId = vi.fn<() => "price_test_reconfigured">(
      () => "price_test_reconfigured"
    )
    const provider = createStripeBillingProvider({
      getClient: () => client,
      getFixedMonthlyPriceId,
    })
    const expiresAt = new Date("2026-05-22T12:30:00.000Z")

    await Effect.runPromise(
      Effect.flip(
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
    )

    const providerRequest = createSession.mock.calls[0]
    const requestBody = providerRequest?.[0]
    if (!requestBody) {
      throw new Error("Expected Stripe checkout session creation to run.")
    }
    expect(requestBody.expires_at).toBe(Math.floor(expiresAt.getTime() / 1_000))
    expect(requestBody.line_items).toEqual([
      {
        price: "price_test_persisted",
        quantity: 1,
      },
    ])
    expect(providerRequest[1]).toEqual({ idempotencyKey: "checkout-expiration-key" })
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

  it("discards foreign provider causes and arbitrary foreign error codes", async () => {
    const client = createStripeClient("sk_test_har148_provider_client")
    const foreignCause = createSensitiveCause()

    vi.spyOn(client.customers, "create").mockRejectedValue(foreignCause)

    const provider = createStripeBillingProvider({
      getClient: () => client,
    })
    const exit = await Effect.runPromiseExit(
      provider.createCustomerEffect({
        idempotencyKey: "har148-customer-create",
        organizationId: "org_har148",
      })
    )
    const error = findFailedError(exit)

    expect(error).toBeInstanceOf(PaymentsProviderError)

    if (!(error instanceof PaymentsProviderError)) {
      throw new Error("Expected a PaymentsProviderError.")
    }

    expect(error).toMatchObject({
      cause: "redacted",
      operation: "stripe.customers.create",
      provider: "stripe",
      providerCode: null,
    })
    expectSensitiveValuesAbsent(JSON.stringify(error))
    expectSensitiveValuesAbsent(Cause.pretty(Cause.fail(error)))
  })

  it("retains public codes only from actual Stripe SDK errors", async () => {
    const client = createStripeClient("sk_test_har148_stripe_error")
    const stripeError = new Stripe.errors.StripeInvalidRequestError({
      code: "resource_missing",
      message: sensitiveValues.join(" | "),
      type: "invalid_request_error",
    })

    vi.spyOn(client.subscriptions, "retrieve").mockRejectedValue(stripeError)

    const provider = createStripeBillingProvider({
      getClient: () => client,
    })
    const exit = await Effect.runPromiseExit(
      provider.retrieveSubscriptionEffect({
        providerSubscriptionId: "sub_har148",
      })
    )
    const error = findFailedError(exit)

    expect(error).toBeInstanceOf(PaymentsProviderError)

    if (!(error instanceof PaymentsProviderError)) {
      throw new Error("Expected a PaymentsProviderError.")
    }

    expect(error).toMatchObject({
      cause: "redacted",
      operation: "stripe.subscriptions.retrieve",
      provider: "stripe",
      providerCode: "resource_missing",
    })
    expectSensitiveValuesAbsent(JSON.stringify(error))
    expectSensitiveValuesAbsent(Cause.pretty(Cause.fail(error)))
  })

  it("discards webhook payload, signature, and secret failures", async () => {
    const client = createStripeClient("sk_test_har148_webhook_client")
    const payload = sensitiveValues[4]
    const signature = sensitiveValues[3]
    const webhookSecret = sensitiveValues[2] as StripeWebhookSecret
    const foreignCause = createSensitiveCause()

    vi.spyOn(client.webhooks, "constructEventAsync").mockRejectedValue(foreignCause)

    const provider = createStripeBillingProvider({
      getClient: () => client,
      getWebhookSecret: () => webhookSecret,
    })
    const exit = await Effect.runPromiseExit(
      provider.constructWebhookEventEffect({
        payload,
        signature,
      })
    )
    const error = findFailedError(exit)

    expect(error).toBeInstanceOf(PaymentsWebhookVerificationError)

    if (!(error instanceof PaymentsWebhookVerificationError)) {
      throw new Error("Expected a PaymentsWebhookVerificationError.")
    }

    expect(error).toMatchObject({
      cause: "redacted",
      provider: "stripe",
    })
    expectSensitiveValuesAbsent(JSON.stringify(error))
    expectSensitiveValuesAbsent(Cause.pretty(Cause.fail(error)))
  })
})

function createSensitiveCause(): Error {
  return Object.assign(new Error(sensitiveValues.join(" | ")), {
    authorization: sensitiveValues[3],
    cardNumber: sensitiveValues[1],
    code: sensitiveValues[0],
    request: {
      body: sensitiveValues[4],
    },
    webhookSecret: sensitiveValues[2],
  })
}

function expectSensitiveValuesAbsent(output: string): void {
  for (const sensitiveValue of sensitiveValues) {
    expect(output).not.toContain(sensitiveValue)
  }
}

function findFailedError(exit: Exit.Exit<unknown, unknown>): unknown {
  if (Exit.isSuccess(exit)) {
    return undefined
  }

  return exit.cause.reasons.find(Cause.isFailReason)?.error
}
