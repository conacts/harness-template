import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

export type StripePublishableKey = `pk_${string}`
export type StripeMcpKey = `ek_${string}`
export type StripeSecretKey = `sk_${string}`
export type StripePriceId = `price_${string}`
export type StripeWebhookSecret = `whsec_${string}`

export type PaymentsRuntimeEnv = {
  readonly NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?: string
  readonly STRIPE_FIXED_MONTHLY_PRICE_ID?: string
  readonly STRIPE_MCP_KEY?: string
  readonly STRIPE_PUBLISHABLE_KEY?: string
  readonly STRIPE_SECRET_KEY?: string
  readonly STRIPE_WEBHOOK_SECRET?: string
}

const readPaymentsRuntimeEnv = (): PaymentsRuntimeEnv => ({
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,
  STRIPE_FIXED_MONTHLY_PRICE_ID: process.env.STRIPE_FIXED_MONTHLY_PRICE_ID,
  STRIPE_MCP_KEY: process.env.STRIPE_MCP_KEY,
  STRIPE_PUBLISHABLE_KEY: process.env.STRIPE_PUBLISHABLE_KEY,
  STRIPE_SECRET_KEY: process.env.STRIPE_SECRET_KEY,
  STRIPE_WEBHOOK_SECRET: process.env.STRIPE_WEBHOOK_SECRET,
})

export const stripePublishableKeySchema = createPrefixedKeySchema<"pk_">(
  "pk_",
  "Stripe publishable key"
)
export const stripeMcpKeySchema = createPrefixedKeySchema<"ek_">("ek_", "Stripe MCP key")
export const stripePriceIdSchema = createPrefixedKeySchema<"price_">("price_", "Stripe price id")
export const stripeSecretKeySchema = createPrefixedKeySchema<"sk_">("sk_", "Stripe secret key")
export const stripeWebhookSecretSchema = createPrefixedKeySchema<"whsec_">(
  "whsec_",
  "Stripe webhook secret"
)

export const createPaymentsEnv = (runtimeEnv: PaymentsRuntimeEnv = readPaymentsRuntimeEnv()) =>
  createEnv({
    server: {
      NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: stripePublishableKeySchema.optional(),
      STRIPE_FIXED_MONTHLY_PRICE_ID: stripePriceIdSchema.optional(),
      STRIPE_MCP_KEY: stripeMcpKeySchema.optional(),
      STRIPE_PUBLISHABLE_KEY: stripePublishableKeySchema.optional(),
      STRIPE_SECRET_KEY: stripeSecretKeySchema.optional(),
      STRIPE_WEBHOOK_SECRET: stripeWebhookSecretSchema.optional(),
    },
    runtimeEnvStrict: {
      NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: runtimeEnv.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,
      STRIPE_FIXED_MONTHLY_PRICE_ID: runtimeEnv.STRIPE_FIXED_MONTHLY_PRICE_ID,
      STRIPE_MCP_KEY: runtimeEnv.STRIPE_MCP_KEY,
      STRIPE_PUBLISHABLE_KEY: runtimeEnv.STRIPE_PUBLISHABLE_KEY,
      STRIPE_SECRET_KEY: runtimeEnv.STRIPE_SECRET_KEY,
      STRIPE_WEBHOOK_SECRET: runtimeEnv.STRIPE_WEBHOOK_SECRET,
    },
    emptyStringAsUndefined: true,
    onValidationError: (issues) => {
      throw new Error(
        [
          "Invalid payments environment.",
          ...issues.map((issue) => {
            const issuePath =
              issue.path
                ?.map((segment) => String(typeof segment === "object" ? segment.key : segment))
                .join(".") ?? ""
            const path = issuePath.length > 0 ? issuePath : "environment"

            return `- ${path}: ${issue.message}`
          }),
        ].join("\n")
      )
    },
  })

export type PaymentsEnv = ReturnType<typeof createPaymentsEnv>

export const env = createPaymentsEnv()

export function getStripePublishableKey(paymentsEnv: PaymentsEnv = env): StripePublishableKey {
  const key = paymentsEnv.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? paymentsEnv.STRIPE_PUBLISHABLE_KEY

  if (key === undefined || key.length === 0) {
    throw new Error(
      [
        "A Stripe publishable key is required.",
        "Set NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY or STRIPE_PUBLISHABLE_KEY.",
      ].join("\n")
    )
  }

  return key
}

export function getStripeSecretKey(paymentsEnv: PaymentsEnv = env): StripeSecretKey {
  if (paymentsEnv.STRIPE_SECRET_KEY === undefined || paymentsEnv.STRIPE_SECRET_KEY.length === 0) {
    throw new Error("STRIPE_SECRET_KEY is required for server-side Stripe API calls.")
  }

  return paymentsEnv.STRIPE_SECRET_KEY
}

export function getStripeFixedMonthlyPriceId(paymentsEnv: PaymentsEnv = env): StripePriceId {
  if (
    paymentsEnv.STRIPE_FIXED_MONTHLY_PRICE_ID === undefined ||
    paymentsEnv.STRIPE_FIXED_MONTHLY_PRICE_ID.length === 0
  ) {
    throw new Error(
      [
        "STRIPE_FIXED_MONTHLY_PRICE_ID is required for Stripe-hosted subscription checkout.",
        "Run `pnpm payments:setup:stripe` with STRIPE_SECRET_KEY, then add the printed price id to the API environment.",
      ].join("\n")
    )
  }

  return paymentsEnv.STRIPE_FIXED_MONTHLY_PRICE_ID
}

export function getStripeWebhookSecret(paymentsEnv: PaymentsEnv = env): StripeWebhookSecret {
  if (
    paymentsEnv.STRIPE_WEBHOOK_SECRET === undefined ||
    paymentsEnv.STRIPE_WEBHOOK_SECRET.length === 0
  ) {
    throw new Error("STRIPE_WEBHOOK_SECRET is required for Stripe webhook verification.")
  }

  return paymentsEnv.STRIPE_WEBHOOK_SECRET
}

export function getStripeMcpKey(paymentsEnv: PaymentsEnv = env): StripeMcpKey {
  if (paymentsEnv.STRIPE_MCP_KEY === undefined || paymentsEnv.STRIPE_MCP_KEY.length === 0) {
    throw new Error("STRIPE_MCP_KEY is required for Stripe MCP workflows.")
  }

  return paymentsEnv.STRIPE_MCP_KEY
}

function createPrefixedKeySchema<const Prefix extends string>(prefix: Prefix, label: string) {
  return z.custom<`${Prefix}${string}`>(
    (value) =>
      typeof value === "string" &&
      value.startsWith(prefix) &&
      value.length > prefix.length &&
      !/\s/.test(value) &&
      !value.includes("*"),
    {
      message: `Expected ${label} starting with ${prefix}, with no whitespace or placeholder characters.`,
    }
  )
}
