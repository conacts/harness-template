import {
  createVercelQueueHandler,
  createVercelQueueNodeHandler,
  type CreateVercelQueueHandlerOptions,
  type CreateVercelQueueNodeHandlerOptions,
  type QueueEventDispatcher,
  type QueueEventHandlers,
  type UnknownQueueEventPolicy,
  type VercelQueueCallbackHandler,
  type VercelQueueNodeCallbackHandler,
} from "@repo/queues"

import { createDefaultQueueHandlers } from "./handlers.js"
import { createApiQueueEventDispatcher } from "./service.js"

export const defaultQueueVisibilityTimeoutSeconds = 600
export const maxQueueDeliveryAttempts = 5

export type CreateApiQueueConsumerOptions = Omit<
  CreateVercelQueueHandlerOptions,
  "dispatcher" | "handlers" | "unknownEventPolicy"
> & {
  dispatcher?: QueueEventDispatcher
  handlers?: QueueEventHandlers
  unknownEventPolicy?: UnknownQueueEventPolicy
}

export function createApiQueueConsumer(
  options: CreateApiQueueConsumerOptions = {}
): VercelQueueCallbackHandler {
  const dispatcher =
    options.dispatcher ??
    createApiQueueEventDispatcher({
      handlers: options.handlers ?? createDefaultQueueHandlers(),
      unknownEventPolicy: options.unknownEventPolicy,
    })

  return createVercelQueueHandler({
    ...options,
    dispatcher,
    retry: options.retry ?? defaultQueueRetry,
    visibilityTimeoutSeconds:
      options.visibilityTimeoutSeconds ?? defaultQueueVisibilityTimeoutSeconds,
  })
}

export type CreateApiQueueNodeConsumerOptions = Omit<
  CreateVercelQueueNodeHandlerOptions,
  "dispatcher" | "handlers" | "unknownEventPolicy"
> & {
  dispatcher?: QueueEventDispatcher
  handlers?: QueueEventHandlers
  unknownEventPolicy?: UnknownQueueEventPolicy
}

export function createApiQueueNodeConsumer(
  options: CreateApiQueueNodeConsumerOptions = {}
): VercelQueueNodeCallbackHandler {
  const dispatcher =
    options.dispatcher ??
    createApiQueueEventDispatcher({
      handlers: options.handlers ?? createDefaultQueueHandlers(),
      unknownEventPolicy: options.unknownEventPolicy,
    })

  return createVercelQueueNodeHandler({
    ...options,
    dispatcher,
    retry: options.retry ?? defaultQueueRetry,
    visibilityTimeoutSeconds:
      options.visibilityTimeoutSeconds ?? defaultQueueVisibilityTimeoutSeconds,
  })
}

export const defaultQueueRetry: NonNullable<CreateVercelQueueHandlerOptions["retry"]> = (
  _error,
  metadata
) => {
  if (metadata.deliveryCount >= maxQueueDeliveryAttempts) {
    return { acknowledge: true }
  }

  return {
    afterSeconds: Math.min(300, 2 ** metadata.deliveryCount * 5),
  }
}
