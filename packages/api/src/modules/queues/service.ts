import {
  createQueueEventDispatcher,
  type CreateQueueEventDispatcherOptions,
  type DispatchQueueEventInput,
  type DispatchQueueEventResult,
  type QueueEventDispatcher,
  type QueueEventHandlers,
  type UnknownQueueEventPolicy,
} from "@repo/queues"
import { ZodError } from "zod"

import { createQueueEventPayloadInvalidError } from "./errors.js"

export type ApiQueueEventDispatcher = QueueEventDispatcher

export type CreateApiQueueEventDispatcherOptions = {
  handlers?: QueueEventHandlers
  unknownEventPolicy?: UnknownQueueEventPolicy
}

export function createApiQueueEventDispatcher(
  options: CreateApiQueueEventDispatcherOptions = {}
): ApiQueueEventDispatcher {
  const dispatcher = createQueueEventDispatcher({
    handlers: options.handlers,
    unknownEventPolicy: options.unknownEventPolicy,
  } satisfies CreateQueueEventDispatcherOptions)

  return {
    async dispatchQueueEvent(input: DispatchQueueEventInput): Promise<DispatchQueueEventResult> {
      try {
        return await dispatcher.dispatchQueueEvent(input)
      } catch (error) {
        if (error instanceof ZodError) {
          throw createQueueEventPayloadInvalidError(error)
        }

        throw error
      }
    },
  }
}
