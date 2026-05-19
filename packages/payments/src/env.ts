import { createEnv } from "@t3-oss/env-core"
import { z } from "zod"

export type StripePublishableKey = `pk_${string}`
export type StripeMcpKey = `ek_${string}`
export type StripeSecretKey = `sk_${string}`

export type PaymentsRuntimeEnv = {
  readonly NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?: string
  readonly STRIPE_MCP_KEY?: string
  readonly STRIPE_PUBLISHABLE_KEY?: string
  readonly STRIPE_SECRET_KEY?: string
}

export const stripePublishableKeySchema = createPrefixedKeySchema<"pk_">(
  "pk_",
  "Stripe publishable key"
)
export const stripeMcpKeySchema = createPrefixedKeySchema<"ek_">("ek_", "Stripe MCP key")
export const stripeSecretKeySchema = createPrefixedKeySchema<"sk_">("sk_", "Stripe secret key")

export const createPaymentsEnv = (runtimeEnv: PaymentsRuntimeEnv = process.env) =>
  createEnv({
    server: {
      NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: stripePublishableKeySchema.optional(),
      STRIPE_MCP_KEY: stripeMcpKeySchema.optional(),
      STRIPE_PUBLISHABLE_KEY: stripePublishableKeySchema.optional(),
      STRIPE_SECRET_KEY: stripeSecretKeySchema.optional(),
    },
    runtimeEnvStrict: {
      NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: runtimeEnv.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,
      STRIPE_MCP_KEY: runtimeEnv.STRIPE_MCP_KEY,
      STRIPE_PUBLISHABLE_KEY: runtimeEnv.STRIPE_PUBLISHABLE_KEY,
      STRIPE_SECRET_KEY: runtimeEnv.STRIPE_SECRET_KEY,
    },
    emptyStringAsUndefined: true,
    onValidationError: (issues) => {
      throw new Error(
        [
          "Invalid payments environment.",
          ...issues.map((issue) => {
            const path = issue.path?.join(".") || "environment"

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

  if (!key) {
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
  if (!paymentsEnv.STRIPE_SECRET_KEY) {
    throw new Error("STRIPE_SECRET_KEY is required for server-side Stripe API calls.")
  }

  return paymentsEnv.STRIPE_SECRET_KEY
}

export function getStripeMcpKey(paymentsEnv: PaymentsEnv = env): StripeMcpKey {
  if (!paymentsEnv.STRIPE_MCP_KEY) {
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
