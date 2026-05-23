export function createBillingCustomerId(): string {
  return `billing_customer_${crypto.randomUUID()}`
}

export function createBillingCheckoutSessionId(): string {
  return `billing_checkout_${crypto.randomUUID()}`
}

export function createBillingSubscriptionId(): string {
  return `billing_subscription_${crypto.randomUUID()}`
}
