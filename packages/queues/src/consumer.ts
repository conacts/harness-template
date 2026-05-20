import type { MessageHandler, MessageMetadata, RetryHandler } from "@vercel/queue"
import { ZodError } from "zod"

import { createVercelQueueClient } from "./client.js"
import { env, type QueuesEnv } from "./env.js"
import { parseQueueEventEnvelope, type QueueEventEnvelope } from "./events.js"
import { QueueEventInvalidError, QueueEventUnhandledError } from "./errors.js"

export type QueueMessageMetadata = {
  readonly consumerGroup: string
  readonly createdAt: Date
  readonly deliveryCount: number
  readonly expiresAt: Date
  readonly messageId: string
  readonly region: string
  readonly topicName: string
}

export type DispatchQueueEventInput = {
  readonly envelope: QueueEventEnvelope
  readonly metadata: QueueMessageMetadata
  readonly receivedAt: Date
}

export type DispatchQueueEventResult = {
  readonly accepted: true
  readonly event: string
  readonly messageId: string
  readonly topicName: string
}

export type QueueEventHandler = (input: DispatchQueueEventInput) => Promise<void> | void

export type QueueEventHandlers = Readonly<Record<string, QueueEventHandler | undefined>>

export type UnknownQueueEventPolicy = "accept" | "reject"

export type QueueEventDispatcher = {
  readonly dispatchQueueEvent: (input: DispatchQueueEventInput) => Promise<DispatchQueueEventResult>
}

export type CreateQueueEventDispatcherOptions = {
  readonly handlers?: QueueEventHandlers
  readonly unknownEventPolicy?: UnknownQueueEventPolicy
}

export type VercelQueueCallbackHandler = ReturnType<
  ReturnType<typeof createVercelQueueClient>["handleCallback"]
>
export type VercelQueueNodeCallbackHandler = ReturnType<
  ReturnType<typeof createVercelQueueClient>["handleNodeCallback"]
>

export type VercelQueueHandlerClient = {
  readonly handleCallback: <T = unknown>(
    handler: MessageHandler<T>,
    options?: {
      retry?: RetryHandler
      visibilityTimeoutSeconds?: number
    }
  ) => VercelQueueCallbackHandler
}

export type VercelQueueNodeHandlerClient = {
  readonly handleNodeCallback: <T = unknown>(
    handler: MessageHandler<T>,
    options?: {
      retry?: RetryHandler
      visibilityTimeoutSeconds?: number
    }
  ) => VercelQueueNodeCallbackHandler
}

export type CreateVercelQueueHandlerOptions = CreateQueueEventDispatcherOptions & {
  readonly dispatcher?: QueueEventDispatcher
  readonly now?: () => Date
  readonly queueClient?: VercelQueueHandlerClient
  readonly queuesEnv?: QueuesEnv
  readonly retry?: RetryHandler
  readonly visibilityTimeoutSeconds?: number
}

export type CreateVercelQueueNodeHandlerOptions = Omit<
  CreateVercelQueueHandlerOptions,
  "queueClient"
> & {
  readonly queueClient?: VercelQueueNodeHandlerClient
}

export function createQueueEventDispatcher(
  options: CreateQueueEventDispatcherOptions = {}
): QueueEventDispatcher {
  const unknownEventPolicy = options.unknownEventPolicy ?? "accept"

  return {
    async dispatchQueueEvent(input) {
      const handler = options.handlers?.[input.envelope.event]

      if (!handler && unknownEventPolicy === "reject") {
        throw new QueueEventUnhandledError({ event: input.envelope.event })
      }

      if (handler) {
        await handler(input)
      }

      return {
        accepted: true,
        event: input.envelope.event,
        messageId: input.metadata.messageId,
        topicName: input.metadata.topicName,
      }
    },
  }
}

export function createVercelQueueHandler(
  options: CreateVercelQueueHandlerOptions = {}
): VercelQueueCallbackHandler {
  const dispatcher =
    options.dispatcher ??
    createQueueEventDispatcher({
      handlers: options.handlers,
      unknownEventPolicy: options.unknownEventPolicy,
    })
  const client = options.queueClient ?? createVercelQueueClient(options.queuesEnv ?? env)

  return client.handleCallback<unknown>(
    async (message, metadata) => {
      await dispatcher.dispatchQueueEvent({
        envelope: parseVercelQueueMessage(message),
        metadata: normalizeVercelQueueMetadata(metadata),
        receivedAt: options.now?.() ?? new Date(),
      })
    },
    {
      retry: options.retry,
      visibilityTimeoutSeconds: options.visibilityTimeoutSeconds,
    }
  )
}

export function createVercelQueueNodeHandler(
  options: CreateVercelQueueNodeHandlerOptions = {}
): VercelQueueNodeCallbackHandler {
  const dispatcher =
    options.dispatcher ??
    createQueueEventDispatcher({
      handlers: options.handlers,
      unknownEventPolicy: options.unknownEventPolicy,
    })
  const client = options.queueClient ?? createVercelQueueClient(options.queuesEnv ?? env)

  return client.handleNodeCallback<unknown>(
    async (message, metadata) => {
      await dispatcher.dispatchQueueEvent({
        envelope: parseVercelQueueMessage(message),
        metadata: normalizeVercelQueueMetadata(metadata),
        receivedAt: options.now?.() ?? new Date(),
      })
    },
    {
      retry: options.retry,
      visibilityTimeoutSeconds: options.visibilityTimeoutSeconds,
    }
  )
}

export function normalizeVercelQueueMetadata(metadata: MessageMetadata): QueueMessageMetadata {
  return {
    consumerGroup: metadata.consumerGroup,
    createdAt: metadata.createdAt,
    deliveryCount: metadata.deliveryCount,
    expiresAt: metadata.expiresAt,
    messageId: metadata.messageId,
    region: metadata.region,
    topicName: metadata.topicName,
  }
}

function parseVercelQueueMessage(message: unknown): QueueEventEnvelope {
  try {
    return parseQueueEventEnvelope(message)
  } catch (error) {
    if (error instanceof ZodError) {
      throw new QueueEventInvalidError({
        issues: error.issues.map((issue) => ({
          message: issue.message,
          path: issue.path.map((path) => (typeof path === "symbol" ? path.toString() : path)),
        })),
      })
    }

    throw error
  }
}
