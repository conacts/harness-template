import {
  type CreateQueueEventDispatcherOptions,
  type DispatchQueueEventInput,
  type DispatchQueueEventResult,
  dispatchQueueEventEffect,
  type QueueEventDispatcher,
  type QueueEventHandlers,
  type UnknownQueueEventPolicy,
} from "@repo/queues"
import { Effect } from "effect"
import { ZodError } from "zod"

import { createQueueEventPayloadInvalidError } from "./errors.js"

export type ApiQueueEventDispatchEffect = Effect.Effect<DispatchQueueEventResult, unknown>

export type ApiQueueEventDispatcher = QueueEventDispatcher & {
  readonly dispatchQueueEventEffect: (input: DispatchQueueEventInput) => ApiQueueEventDispatchEffect
}

export type CreateApiQueueEventDispatcherOptions = {
  handlers?: QueueEventHandlers
  unknownEventPolicy?: UnknownQueueEventPolicy
}

export function createApiQueueEventDispatcher(
  options: CreateApiQueueEventDispatcherOptions = {}
): ApiQueueEventDispatcher {
  const dispatchQueueEvent = (input: DispatchQueueEventInput) =>
    Effect.runPromise(dispatchApiQueueEventEffect(input, options))

  return {
    dispatchQueueEvent,
    dispatchQueueEventEffect: (input) => dispatchApiQueueEventEffect(input, options),
  }
}

export const dispatchApiQueueEventEffect = Effect.fn("api.queues.service.dispatchEvent")(function* (
  input: DispatchQueueEventInput,
  options: CreateApiQueueEventDispatcherOptions = {}
) {
  return yield* dispatchQueueEventEffect(input, options).pipe(
    Effect.catch((error: unknown) => normalizeQueueDispatchError(error))
  )
})

function normalizeQueueDispatchError(error: unknown): Effect.Effect<never, unknown> {
  if (error instanceof ZodError) {
    return Effect.fail(createQueueEventPayloadInvalidError(error))
  }

  return Effect.fail(error)
}
