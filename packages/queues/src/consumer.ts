import type { MessageHandler, MessageMetadata, RetryHandler } from "@vercel/queue"
import { Effect } from "effect"
import { ZodError } from "zod"

import { createVercelQueueClient } from "./client.js"
import { runPromiseEffectOrThrow } from "./effect.js"
import { env, type QueuesEnv } from "./env.js"
import { parseQueueEventEnvelope, type QueueEventEnvelope } from "./events.js"
import { QueueEventInvalidError, QueueEventUnhandledError, QueueHandlerError } from "./errors.js"
import type { QueueAccessHandoff } from "./access.js"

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
  readonly accessHandoff?: QueueAccessHandoff | null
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

export type DispatchQueueEventError = QueueEventUnhandledError | QueueHandlerError

export type DispatchVercelQueueMessageError = DispatchQueueEventError | QueueEventInvalidError

export type CreateQueueEventDispatcherOptions = {
  readonly accessHandoff?:
    | QueueAccessHandoff
    | ((
        input: Omit<DispatchQueueEventInput, "accessHandoff">
      ) => QueueAccessHandoff | null | undefined)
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
  return {
    dispatchQueueEvent: (input) =>
      runPromiseEffectOrThrow(dispatchQueueEventEffect(input, options)),
  }
}

export const dispatchQueueEventEffect: (
  input: DispatchQueueEventInput,
  options?: CreateQueueEventDispatcherOptions
) => Effect.Effect<DispatchQueueEventResult, DispatchQueueEventError> = Effect.fn(
  "queues.consumer.dispatchEvent"
)(function* (input: DispatchQueueEventInput, options: CreateQueueEventDispatcherOptions = {}) {
  const unknownEventPolicy = options.unknownEventPolicy ?? "accept"
  const handler = options.handlers?.[input.envelope.event]
  const inputWithAccess = {
    ...input,
    accessHandoff: resolveQueueAccessHandoff(input, options),
  }

  if (!handler && unknownEventPolicy === "reject") {
    return yield* Effect.fail(new QueueEventUnhandledError({ event: input.envelope.event }))
  }

  if (handler) {
    yield* Effect.tryPromise({
      try: async () => handler(inputWithAccess),
      catch: (cause) =>
        new QueueHandlerError({
          cause,
          event: input.envelope.event,
          messageId: input.metadata.messageId,
          topicName: input.metadata.topicName,
        }),
    })
  }

  const result: DispatchQueueEventResult = {
    accepted: true,
    event: input.envelope.event,
    messageId: input.metadata.messageId,
    topicName: input.metadata.topicName,
  }

  return result
})

function resolveQueueAccessHandoff(
  input: DispatchQueueEventInput,
  options: CreateQueueEventDispatcherOptions
): QueueAccessHandoff | null {
  if (input.accessHandoff !== undefined) {
    return input.accessHandoff
  }

  if (typeof options.accessHandoff === "function") {
    return (
      options.accessHandoff({
        envelope: input.envelope,
        metadata: input.metadata,
        receivedAt: input.receivedAt,
      }) ?? null
    )
  }

  return options.accessHandoff ?? null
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
    (message, metadata) =>
      runPromiseEffectOrThrow(
        dispatchVercelQueueMessageEffect(message, metadata, dispatcher, options)
      ),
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
    (message, metadata) =>
      runPromiseEffectOrThrow(
        dispatchVercelQueueMessageEffect(message, metadata, dispatcher, options)
      ),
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

const dispatchVercelQueueMessageEffect: (
  message: unknown,
  metadata: MessageMetadata,
  dispatcher: QueueEventDispatcher,
  options?: { readonly now?: () => Date }
) => Effect.Effect<void, DispatchVercelQueueMessageError> = Effect.fn(
  "queues.consumer.dispatchVercelMessage"
)(function* (
  message: unknown,
  metadata: MessageMetadata,
  dispatcher: QueueEventDispatcher,
  options: { readonly now?: () => Date } = {}
) {
  const envelope = yield* Effect.try({
    try: () => parseVercelQueueMessage(message),
    catch: toQueueEventInvalidError,
  })
  const normalizedMetadata = normalizeVercelQueueMetadata(metadata)

  yield* Effect.tryPromise({
    try: () =>
      dispatcher.dispatchQueueEvent({
        envelope,
        metadata: normalizedMetadata,
        receivedAt: options.now?.() ?? new Date(),
      }),
    catch: (cause) =>
      normalizeQueueDispatchError(cause, {
        envelope,
        metadata: normalizedMetadata,
      }),
  })
})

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

function toQueueEventInvalidError(cause: unknown): QueueEventInvalidError {
  if (cause instanceof QueueEventInvalidError) {
    return cause
  }

  if (cause instanceof ZodError) {
    return new QueueEventInvalidError({
      issues: cause.issues.map((issue) => ({
        message: issue.message,
        path: issue.path.map((path) => (typeof path === "symbol" ? path.toString() : path)),
      })),
    })
  }

  return new QueueEventInvalidError({
    issues: [
      {
        message: cause instanceof Error ? cause.message : String(cause),
        path: [],
      },
    ],
  })
}

function normalizeQueueDispatchError(
  cause: unknown,
  input: {
    readonly envelope: QueueEventEnvelope
    readonly metadata: QueueMessageMetadata
  }
): DispatchQueueEventError {
  if (cause instanceof QueueEventUnhandledError || cause instanceof QueueHandlerError) {
    return cause
  }

  return new QueueHandlerError({
    cause,
    event: input.envelope.event,
    messageId: input.metadata.messageId,
    topicName: input.metadata.topicName,
  })
}
