import { describe, expect, expectTypeOf, it } from "vitest"

import {
  createPaymentsEnv,
  getStripeFixedMonthlyPriceId,
  getStripeMcpKey,
  getStripePublishableKey,
  getStripeSecretKey,
  getStripeWebhookSecret,
  type StripePriceId,
  type StripeMcpKey,
  type StripePublishableKey,
  type StripeSecretKey,
  type StripeWebhookSecret,
} from "./env.js"

describe("createPaymentsEnv", () => {
  it("accepts Vercel-provisioned Stripe keys with expected prefixes", () => {
    const env = createPaymentsEnv({
      NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_test_public",
      STRIPE_FIXED_MONTHLY_PRICE_ID: "price_fixed_monthly",
      STRIPE_MCP_KEY: "ek_test_mcp",
      STRIPE_PUBLISHABLE_KEY: "pk_test_server_public",
      STRIPE_SECRET_KEY: "sk_test_secret",
      STRIPE_WEBHOOK_SECRET: "whsec_test_secret",
    })

    expect(env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY).toBe("pk_test_public")
    expect(env.STRIPE_FIXED_MONTHLY_PRICE_ID).toBe("price_fixed_monthly")
    expect(env.STRIPE_MCP_KEY).toBe("ek_test_mcp")
    expect(env.STRIPE_PUBLISHABLE_KEY).toBe("pk_test_server_public")
    expect(env.STRIPE_SECRET_KEY).toBe("sk_test_secret")
    expect(env.STRIPE_WEBHOOK_SECRET).toBe("whsec_test_secret")

    expectTypeOf(env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY).toEqualTypeOf<
      StripePublishableKey | undefined
    >()
    expectTypeOf(env.STRIPE_FIXED_MONTHLY_PRICE_ID).toEqualTypeOf<StripePriceId | undefined>()
    expectTypeOf(env.STRIPE_MCP_KEY).toEqualTypeOf<StripeMcpKey | undefined>()
    expectTypeOf(env.STRIPE_SECRET_KEY).toEqualTypeOf<StripeSecretKey | undefined>()
    expectTypeOf(env.STRIPE_WEBHOOK_SECRET).toEqualTypeOf<StripeWebhookSecret | undefined>()
  })

  it("rejects Stripe keys with the wrong prefixes", () => {
    expect(() =>
      createPaymentsEnv({
        NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "sk_test_public",
        STRIPE_FIXED_MONTHLY_PRICE_ID: "prod_test_price",
        STRIPE_MCP_KEY: "sk_test_mcp",
        STRIPE_SECRET_KEY: "pk_test_secret",
        STRIPE_WEBHOOK_SECRET: "sk_test_secret",
      })
    ).toThrow("Invalid payments environment.")
  })

  it("rejects empty, whitespace, and placeholder Stripe keys", () => {
    expect(() =>
      createPaymentsEnv({
        NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_",
      })
    ).toThrow("Invalid payments environment.")

    expect(() =>
      createPaymentsEnv({
        STRIPE_SECRET_KEY: "sk_test secret",
      })
    ).toThrow("Invalid payments environment.")

    expect(() =>
      createPaymentsEnv({
        STRIPE_MCP_KEY: "ek_*****",
      })
    ).toThrow("Invalid payments environment.")

    expect(() =>
      createPaymentsEnv({
        STRIPE_FIXED_MONTHLY_PRICE_ID: "price_*****",
      })
    ).toThrow("Invalid payments environment.")

    expect(() =>
      createPaymentsEnv({
        STRIPE_WEBHOOK_SECRET: "whsec_*****",
      })
    ).toThrow("Invalid payments environment.")
  })
})

describe("getStripeFixedMonthlyPriceId", () => {
  it("returns the configured fixed monthly price id", () => {
    const env = createPaymentsEnv({
      STRIPE_FIXED_MONTHLY_PRICE_ID: "price_fixed_monthly",
    })

    expect(getStripeFixedMonthlyPriceId(env)).toBe("price_fixed_monthly")
  })
})

describe("getStripeWebhookSecret", () => {
  it("returns the configured webhook signing secret", () => {
    const env = createPaymentsEnv({
      STRIPE_WEBHOOK_SECRET: "whsec_test_secret",
    })

    expect(getStripeWebhookSecret(env)).toBe("whsec_test_secret")
  })
})

describe("getStripePublishableKey", () => {
  it("prefers the browser-safe Vercel publishable key", () => {
    const env = createPaymentsEnv({
      NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_test_browser",
      STRIPE_PUBLISHABLE_KEY: "pk_test_server",
    })

    expect(getStripePublishableKey(env)).toBe("pk_test_browser")
  })
})

describe("Stripe operation boundaries", () => {
  it("keeps missing provider secrets optional until their operation runs", () => {
    const env = createPaymentsEnv({})

    expect(() => getStripeSecretKey(env)).toThrow(
      "STRIPE_SECRET_KEY is required for server-side Stripe API calls."
    )
    expect(() => getStripeFixedMonthlyPriceId(env)).toThrow(
      "STRIPE_FIXED_MONTHLY_PRICE_ID is required for Stripe-hosted subscription checkout."
    )
    expect(() => getStripeWebhookSecret(env)).toThrow(
      "STRIPE_WEBHOOK_SECRET is required for Stripe webhook verification."
    )
    expect(() => getStripeMcpKey(env)).toThrow(
      "STRIPE_MCP_KEY is required for Stripe MCP workflows."
    )
  })
})
