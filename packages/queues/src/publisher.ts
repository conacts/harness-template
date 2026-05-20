import type { SendOptions, SendResult } from "@vercel/queue"
import { z } from "zod"

import { createVercelQueueClient } from "./client.js"
import { env, getQueueTopicPrefix, type QueuesEnv } from "./env.js"
import {
  createQueueEventEnvelope,
  type CreateQueueEventEnvelopeOptions,
  type QueueEventEnvelope,
  type QueueEventNameInput,
} from "./events.js"
import { getQueueTopicForEvent, resolveQueueTopicName, type QueueTopicNameInput } from "./topics.js"

export type QueuePublisher = {
  readonly send: <T = unknown>(
    topicName: string,
    payload: T,
    options?: SendOptions
  ) => Promise<SendResult>
}

export type PublishQueueEventInput = {
  readonly delaySeconds?: number
  readonly event: QueueEventNameInput
  readonly headers?: Record<string, string>
  readonly idempotencyKey?: string
  readonly payload?: unknown
  readonly retentionSeconds?: number
  readonly topic?: QueueTopicNameInput
  readonly version?: number
}

export type PublishQueueEventRequest = {
  readonly body: QueueEventEnvelope
  readonly options?: SendOptions
  readonly topicName: string
}

export type PublishQueueEventOptions = CreateQueueEventEnvelopeOptions & {
  readonly publisher?: QueuePublisher
  readonly queuesEnv?: QueuesEnv
  readonly topicPrefix?: string | null
}

export type PublishQueueEventResult = SendResult & {
  readonly event: QueueEventEnvelope
  readonly topicName: string
}

const maxQueueMessageRetentionSeconds = 86_400

export const queueSendOptionsSchema = z
  .object({
    delaySeconds: z.number().int().min(0).max(maxQueueMessageRetentionSeconds).optional(),
    headers: z.record(z.string(), z.string()).optional(),
    idempotencyKey: z.string().min(1).max(512).optional(),
    retentionSeconds: z.number().int().min(60).max(maxQueueMessageRetentionSeconds).optional(),
  })
  .refine(
    (options) =>
      options.delaySeconds === undefined ||
      options.retentionSeconds === undefined ||
      options.delaySeconds <= options.retentionSeconds,
    {
      message: "delaySeconds cannot exceed retentionSeconds.",
      path: ["delaySeconds"],
    }
  )

export function createVercelQueuePublisher(queuesEnv: QueuesEnv = env): QueuePublisher {
  const client = createVercelQueueClient(queuesEnv)

  return {
    send: (topicName, payload, options) => client.send(topicName, payload, options),
  }
}

export async function publishQueueEvent(
  input: PublishQueueEventInput,
  options: PublishQueueEventOptions = {}
): Promise<PublishQueueEventResult> {
  const request = createPublishQueueEventRequest(input, options)
  const publisher = options.publisher ?? createVercelQueuePublisher(options.queuesEnv)
  const result = await publisher.send(request.topicName, request.body, request.options)

  return {
    ...result,
    event: request.body,
    topicName: request.topicName,
  }
}

export function createPublishQueueEventRequest(
  input: PublishQueueEventInput,
  options: PublishQueueEventOptions = {}
): PublishQueueEventRequest {
  const queuesEnv = options.queuesEnv ?? env
  const event = createQueueEventEnvelope(
    {
      event: input.event,
      payload: input.payload,
      version: input.version,
    },
    {
      createId: options.createId,
      now: options.now,
    }
  )
  const topicName = resolveQueueTopicName(input.topic ?? getQueueTopicForEvent(event.event), {
    prefix: resolveTopicPrefix(options, queuesEnv),
  })
  const sendOptions = createQueueSendOptions(input)

  return {
    body: event,
    ...(sendOptions ? { options: sendOptions } : {}),
    topicName,
  }
}

export function createQueueSendOptions(input: PublishQueueEventInput): SendOptions | undefined {
  const parsed = queueSendOptionsSchema.parse({
    delaySeconds: input.delaySeconds,
    headers: input.headers,
    idempotencyKey: input.idempotencyKey,
    retentionSeconds: input.retentionSeconds,
  })
  const entries = Object.entries(parsed).filter(([, value]) => value !== undefined)

  if (entries.length === 0) {
    return undefined
  }

  return Object.fromEntries(entries) as SendOptions
}

function resolveTopicPrefix(
  options: PublishQueueEventOptions,
  queuesEnv: QueuesEnv
): string | null | undefined {
  if ("topicPrefix" in options) {
    return options.topicPrefix
  }

  return getQueueTopicPrefix(queuesEnv)
}
