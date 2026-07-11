import Stripe from "stripe"

import { getStripeSecretKey, type StripeSecretKey } from "../../env.js"

export const STRIPE_API_VERSION = "2026-06-24.dahlia"
export type StripeClientOptions = NonNullable<ConstructorParameters<typeof Stripe>[1]>

let stripeClient: Stripe | undefined

export function createStripeClient(
  secretKey: StripeSecretKey = getStripeSecretKey(),
  options: StripeClientOptions = {}
): Stripe {
  return new Stripe(secretKey, {
    ...options,
    apiVersion: STRIPE_API_VERSION,
    typescript: true,
  })
}

export function getStripeClient(): Stripe {
  stripeClient ??= createStripeClient()

  return stripeClient
}

export { Stripe }
export type { StripeSecretKey }
