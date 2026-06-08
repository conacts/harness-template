import { describe, expect, it } from "vitest"

type SetupModule = {
  readonly formatReadyOutput: (
    price: { readonly id: string; readonly product: string | { readonly id: string } },
    lookupKey: string
  ) => string
  readonly readStripeSetupConfig: (runtimeEnv: Record<string, string | undefined>) => {
    readonly currency: string
    readonly lookupKey: string
    readonly productId?: string
    readonly productName: string
    readonly secretKey: string
    readonly unitAmount: number
  }
}

describe("setup-fixed-subscription script", () => {
  it("requires STRIPE_SECRET_KEY instead of relying on Stripe CLI login", async () => {
    const { readStripeSetupConfig } = await loadSetupModule()

    expect(() => readStripeSetupConfig({})).toThrow("STRIPE_SECRET_KEY is required.")
    expect(() => readStripeSetupConfig({})).toThrow("Stripe CLI login alone is not used")
  })

  it("parses fixed monthly setup inputs", async () => {
    const { readStripeSetupConfig } = await loadSetupModule()

    expect(
      readStripeSetupConfig({
        STRIPE_FIXED_MONTHLY_AMOUNT_CENTS: "2500",
        STRIPE_FIXED_MONTHLY_CURRENCY: "USD",
        STRIPE_FIXED_MONTHLY_PRICE_LOOKUP_KEY: "custom_lookup",
        STRIPE_FIXED_MONTHLY_PRODUCT_ID: "prod_existing",
        STRIPE_FIXED_MONTHLY_PRODUCT_NAME: "Custom Plan",
        STRIPE_SECRET_KEY: "sk_test_secret",
      })
    ).toEqual({
      currency: "usd",
      lookupKey: "custom_lookup",
      productId: "prod_existing",
      productName: "Custom Plan",
      secretKey: "sk_test_secret",
      unitAmount: 2500,
    })
  })

  it("prints only safe setup identifiers", async () => {
    const { formatReadyOutput } = await loadSetupModule()

    expect(
      formatReadyOutput(
        {
          id: "price_test_123",
          product: {
            id: "prod_test_123",
          },
        },
        "harness_business_monthly"
      )
    ).toContain("STRIPE_FIXED_MONTHLY_PRICE_ID=price_test_123")
  })
})

async function loadSetupModule(): Promise<SetupModule> {
  return (await import("./setup-fixed-subscription.mjs")) as SetupModule
}
