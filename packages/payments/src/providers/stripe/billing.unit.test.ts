import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import type { StripeWebhookSecret } from "../../env.js"
import { createStripeBillingProvider } from "./billing.js"
import { createStripeClient } from "./client.js"

describe("createStripeBillingProvider", () => {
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
