import { randomUUID } from "node:crypto"

import { z } from "zod"

export const queueEventNames = {
  email: {
    sendRequested: "email.send_requested",
  },
  workspace: {
    created: "workspace.created",
  },
} as const

type QueueEventGroups = typeof queueEventNames

export type QueueEventName = {
  [Group in keyof QueueEventGroups]: QueueEventGroups[Group][keyof QueueEventGroups[Group]]
}[keyof QueueEventGroups]

export type QueueEventId = `evt_${string}`

export type QueueEventNameInput = QueueEventName | (string & {})

const queueEventIdPattern =
  /^evt_[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export const queueEventNameSchema = z
  .string()
  .min(3)
  .max(120)
  .regex(/^[a-z][a-z0-9]*(?:\.[a-z][a-z0-9_]*[a-z0-9])+$/)

export const queueEventIdSchema = z.custom<QueueEventId>(
  (value) => typeof value === "string" && queueEventIdPattern.test(value),
  {
    message: "Expected a queue event id formatted as evt_<uuid>.",
  }
)

export const queueEventOccurredAtSchema = z.iso.datetime()

export const queueEventVersionSchema = z.number().int().min(1).max(999)

export const queueEventEnvelopeSchema = z.object({
  id: queueEventIdSchema,
  event: queueEventNameSchema,
  version: queueEventVersionSchema,
  occurredAt: queueEventOccurredAtSchema,
  payload: z.unknown().optional(),
})

export type QueueEventEnvelope = z.infer<typeof queueEventEnvelopeSchema>

export type CreateQueueEventEnvelopeInput = {
  readonly event: QueueEventNameInput
  readonly payload?: unknown
  readonly version?: number
}

export type CreateQueueEventEnvelopeOptions = {
  readonly createId?: () => QueueEventId | string
  readonly now?: () => Date
}

export function createQueueEventId(createUuid: () => string = randomUUID): QueueEventId {
  return queueEventIdSchema.parse(`evt_${createUuid()}`)
}

export function createQueueEventEnvelope(
  input: CreateQueueEventEnvelopeInput,
  options: CreateQueueEventEnvelopeOptions = {}
): QueueEventEnvelope {
  const id = options.createId?.() ?? createQueueEventId()
  const occurredAt = (options.now?.() ?? new Date()).toISOString()

  return parseQueueEventEnvelope({
    id,
    event: input.event,
    version: input.version ?? 1,
    occurredAt,
    ...(input.payload === undefined ? {} : { payload: input.payload }),
  })
}

export function parseQueueEventEnvelope(value: unknown): QueueEventEnvelope {
  return queueEventEnvelopeSchema.parse(value)
}
