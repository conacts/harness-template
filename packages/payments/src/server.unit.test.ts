import Stripe from "stripe"
import { describe, expect, it } from "vitest"

import { createStripeClient, STRIPE_API_VERSION } from "./server.js"

describe("createStripeClient", () => {
  it("creates a Stripe client pinned to the package API version", () => {
    const client = createStripeClient("sk_test_secret")

    expect(client).toBeInstanceOf(Stripe)
    expect(STRIPE_API_VERSION).toBe("2026-04-22.dahlia")
  })
})
