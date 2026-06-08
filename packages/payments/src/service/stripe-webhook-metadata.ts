import type { BillingMetadata } from "@repo/db/schema"

const stripeWebhookSubscriptionMetadataKeys = {
  eventCreatedAt: "stripeWebhookEventCreatedAt",
  eventId: "stripeWebhookEventId",
  eventType: "stripeWebhookEventType",
} as const

export function createStripeWebhookSubscriptionMetadata(
  metadata: BillingMetadata | null | undefined,
  event: {
    readonly eventCreatedAt: Date
    readonly eventId: string
    readonly eventType: string
  }
): BillingMetadata {
  return {
    ...metadata,
    [stripeWebhookSubscriptionMetadataKeys.eventCreatedAt]: event.eventCreatedAt.toISOString(),
    [stripeWebhookSubscriptionMetadataKeys.eventId]: event.eventId,
    [stripeWebhookSubscriptionMetadataKeys.eventType]: event.eventType,
  }
}

export function readStripeWebhookEventCreatedAt(
  metadata: BillingMetadata | null | undefined
): Date | null {
  const value = metadata?.[stripeWebhookSubscriptionMetadataKeys.eventCreatedAt]

  if (typeof value !== "string") {
    return null
  }

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return null
  }

  return date
}
