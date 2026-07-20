import type { Effect } from "effect"

import type { EmailConfigurationError, EmailProviderError } from "../errors.js"

export type RenderedEmail = {
  readonly html: string
  readonly idempotencyKey: string
  readonly subject: string
  readonly text: string
  readonly to: string
}

export type EmailDeliveryReceipt = {
  readonly deliveryId: string
  readonly mode: "capture" | "resend"
}

export type EmailTransport = {
  readonly sendEffect: (
    email: RenderedEmail
  ) => Effect.Effect<EmailDeliveryReceipt, EmailConfigurationError | EmailProviderError>
}
