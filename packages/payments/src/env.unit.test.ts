import { describe, expect, expectTypeOf, it } from "vitest"

import {
  createPaymentsEnv,
  getStripePublishableKey,
  type StripeMcpKey,
  type StripePublishableKey,
  type StripeSecretKey,
} from "./env.js"

describe("createPaymentsEnv", () => {
  it("accepts Vercel-provisioned Stripe keys with expected prefixes", () => {
    const env = createPaymentsEnv({
      NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_test_public",
      STRIPE_MCP_KEY: "ek_test_mcp",
      STRIPE_PUBLISHABLE_KEY: "pk_test_server_public",
      STRIPE_SECRET_KEY: "sk_test_secret",
    })

    expect(env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY).toBe("pk_test_public")
    expect(env.STRIPE_MCP_KEY).toBe("ek_test_mcp")
    expect(env.STRIPE_PUBLISHABLE_KEY).toBe("pk_test_server_public")
    expect(env.STRIPE_SECRET_KEY).toBe("sk_test_secret")

    expectTypeOf(env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY).toEqualTypeOf<
      StripePublishableKey | undefined
    >()
    expectTypeOf(env.STRIPE_MCP_KEY).toEqualTypeOf<StripeMcpKey | undefined>()
    expectTypeOf(env.STRIPE_SECRET_KEY).toEqualTypeOf<StripeSecretKey | undefined>()
  })

  it("rejects Stripe keys with the wrong prefixes", () => {
    expect(() =>
      createPaymentsEnv({
        NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "sk_test_public",
        STRIPE_MCP_KEY: "sk_test_mcp",
        STRIPE_SECRET_KEY: "pk_test_secret",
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
