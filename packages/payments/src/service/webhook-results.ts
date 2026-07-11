import type {
  StripeCheckoutSessionCompletedWebhookEvent,
  StripeSubscriptionWebhookEvent,
  StripeUnhandledWebhookEvent,
} from "../providers/stripe/billing.js"
import type { StripeWebhookSyncResult } from "./types.js"

export function createHandledWebhookResult(input: {
  readonly eventId: string
  readonly eventType: string
}): StripeWebhookSyncResult {
  return {
    eventId: input.eventId,
    eventType: input.eventType,
    handled: true,
    received: true,
  }
}

export function createUnhandledWebhookResult(
  input:
    | StripeCheckoutSessionCompletedWebhookEvent
    | StripeSubscriptionWebhookEvent
    | StripeUnhandledWebhookEvent
): StripeWebhookSyncResult {
  return {
    eventId: input.eventId,
    eventType: input.eventType,
    handled: false,
    received: true,
  }
}
