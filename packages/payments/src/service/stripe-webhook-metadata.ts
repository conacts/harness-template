import type { BillingMetadata } from "@repo/db/schema"

type StripeWebhookSubscriptionMetadataEvent = {
  readonly eventCreatedAt: Date
  readonly eventId: string
  readonly eventType: string
}

type CreateStripeWebhookSubscriptionMetadataOptions = {
  readonly existingMetadata?: BillingMetadata | null | undefined
}

const stripeWebhookSubscriptionMetadataKeys = {
  eventCreatedAt: "stripeWebhookEventCreatedAt",
  eventId: "stripeWebhookEventId",
  eventType: "stripeWebhookEventType",
} as const

export function createStripeWebhookSubscriptionMetadata(
  metadata: BillingMetadata | null | undefined,
  event: StripeWebhookSubscriptionMetadataEvent,
  options?: CreateStripeWebhookSubscriptionMetadataOptions
): BillingMetadata {
  const metadataEvent = selectStripeWebhookSubscriptionMetadataEvent(
    event,
    options?.existingMetadata
  )

  return {
    ...metadata,
    [stripeWebhookSubscriptionMetadataKeys.eventCreatedAt]:
      metadataEvent.eventCreatedAt.toISOString(),
    [stripeWebhookSubscriptionMetadataKeys.eventId]: metadataEvent.eventId,
    [stripeWebhookSubscriptionMetadataKeys.eventType]: metadataEvent.eventType,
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

function selectStripeWebhookSubscriptionMetadataEvent(
  event: StripeWebhookSubscriptionMetadataEvent,
  existingMetadata: BillingMetadata | null | undefined
): StripeWebhookSubscriptionMetadataEvent {
  const existingEventCreatedAt = readStripeWebhookEventCreatedAt(existingMetadata)

  if (
    existingEventCreatedAt === null ||
    existingEventCreatedAt.getTime() <= event.eventCreatedAt.getTime()
  ) {
    return event
  }

  return {
    eventCreatedAt: existingEventCreatedAt,
    eventId:
      readStripeWebhookMetadataString(
        existingMetadata,
        stripeWebhookSubscriptionMetadataKeys.eventId
      ) ?? event.eventId,
    eventType:
      readStripeWebhookMetadataString(
        existingMetadata,
        stripeWebhookSubscriptionMetadataKeys.eventType
      ) ?? event.eventType,
  }
}

function readStripeWebhookMetadataString(
  metadata: BillingMetadata | null | undefined,
  key: (typeof stripeWebhookSubscriptionMetadataKeys)[keyof typeof stripeWebhookSubscriptionMetadataKeys]
): string | null {
  const value = metadata?.[key]

  if (typeof value !== "string") {
    return null
  }

  return value
}
