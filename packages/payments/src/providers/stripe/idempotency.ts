export type StripeCustomerIdempotencyKeyInput = {
  readonly organizationId: string
}

export type StripeCheckoutSessionIdempotencyKeyInput = {
  readonly billingCheckoutSessionId: string
  readonly organizationId: string
}

export type StripeSubscriptionMutationIdempotencyKeyInput = {
  readonly mutationId: string
  readonly organizationId: string
  readonly providerSubscriptionId: string
}

export function createStripeCustomerIdempotencyKey(
  input: StripeCustomerIdempotencyKeyInput
): string {
  return createStripeIdempotencyKey(["billing.customer.create", input.organizationId])
}

export function createStripeCheckoutSessionIdempotencyKey(
  input: StripeCheckoutSessionIdempotencyKeyInput
): string {
  return createStripeIdempotencyKey([
    "billing.checkout_session.create",
    input.organizationId,
    input.billingCheckoutSessionId,
  ])
}

export function createStripeSubscriptionMutationIdempotencyKey(
  input: StripeSubscriptionMutationIdempotencyKeyInput
): string {
  return createStripeIdempotencyKey([
    "billing.subscription.mutate",
    input.organizationId,
    input.providerSubscriptionId,
    input.mutationId,
  ])
}

function createStripeIdempotencyKey(parts: readonly string[]): string {
  return ["harness", ...parts.map(normalizeIdempotencyKeySegment)].join(":")
}

function normalizeIdempotencyKeySegment(value: string): string {
  return value.trim().replaceAll(/[^A-Za-z0-9._-]/g, "_")
}
