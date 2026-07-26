import { createHash } from "node:crypto"
import { Effect } from "effect"

import type { EmailTransport, RenderedEmail } from "./types.js"

export type CapturedEmail = RenderedEmail & {
  readonly capturedAt: string
  readonly deliveryId: string
  readonly from: string
}

export type InMemoryEmailTransport = EmailTransport & {
  readonly clear: () => void
  readonly list: () => ReadonlyArray<CapturedEmail>
}

export function createInMemoryEmailTransport(options: {
  readonly from: string
  readonly now?: () => Date
}): InMemoryEmailTransport {
  const capturedEmails = new Map<string, CapturedEmail>()
  const now = options.now ?? (() => new Date())

  return {
    clear: () => {
      capturedEmails.clear()
    },
    list: () => [...capturedEmails.values()].map((email) => ({ ...email })),
    sendEffect: (email) =>
      Effect.sync(() => {
        const deliveryId = createCaptureDeliveryId(email.idempotencyKey)
        const existing = capturedEmails.get(email.idempotencyKey)

        if (!existing) {
          capturedEmails.set(email.idempotencyKey, {
            ...email,
            capturedAt: now().toISOString(),
            deliveryId,
            from: options.from,
          })
        }

        return {
          deliveryId,
          mode: "capture" as const,
        }
      }),
  }
}

function createCaptureDeliveryId(idempotencyKey: string): string {
  return `capture_${createHash("sha256").update(idempotencyKey).digest("hex").slice(0, 24)}`
}
