import { describe, expect, it } from "vitest"

import { paymentsServiceAccessClassifications } from "./access-classification.js"
import { createPaymentsService } from "./factory.js"

describe("payment service access classifications", () => {
  it("classifies every exported service method", () => {
    const service = createPaymentsService()

    expect(Object.keys(paymentsServiceAccessClassifications).sort()).toEqual(
      Object.keys(service).sort()
    )
  })

  it("binds callback writes to the signature-verified webhook workflow", () => {
    expect(paymentsServiceAccessClassifications.syncStripeWebhookEventEffect).toEqual({
      actionIds: ["payments.webhook.stripe.sync"],
      enforcement: "provider-verification",
      kind: "public-action",
    })
    expect(paymentsServiceAccessClassifications.markCheckoutSessionCompletedEffect).toMatchObject({
      allowedCallers: ["verified Stripe webhook workflow"],
      boundary: "callback",
      kind: "internal-port",
    })
  })
})
