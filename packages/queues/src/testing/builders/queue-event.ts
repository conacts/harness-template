import { buildQueueEventEnvelope } from "../factories/queue-event.js"
import type { QueueEventEnvelopeFactoryInput } from "../types.js"

export type QueueEventEnvelopeBuilder = {
  readonly build: () => ReturnType<typeof buildQueueEventEnvelope>
  readonly event: (value: string) => QueueEventEnvelopeBuilder
  readonly id: (value: string) => QueueEventEnvelopeBuilder
  readonly occurredAt: (value: string) => QueueEventEnvelopeBuilder
  readonly payload: (value: unknown) => QueueEventEnvelopeBuilder
  readonly version: (value: number) => QueueEventEnvelopeBuilder
}

export function queueEventEnvelopeBuilder(
  overrides: QueueEventEnvelopeFactoryInput = {}
): QueueEventEnvelopeBuilder {
  let values = buildQueueEventEnvelope(overrides)

  const builder: QueueEventEnvelopeBuilder = {
    build: () => values,
    event: (value) => {
      values = {
        ...values,
        event: value,
      }

      return builder
    },
    id: (value) => {
      values = {
        ...values,
        id: value as `evt_${string}`,
      }

      return builder
    },
    occurredAt: (value) => {
      values = {
        ...values,
        occurredAt: value,
      }

      return builder
    },
    payload: (value) => {
      values = {
        ...values,
        payload: value,
      }

      return builder
    },
    version: (value) => {
      values = {
        ...values,
        version: value,
      }

      return builder
    },
  }

  return builder
}
