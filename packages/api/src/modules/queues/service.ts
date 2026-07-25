import {
  type DispatchQueueEventInput,
  type DispatchQueueEventResult,
  type DispatchQueueEventError,
  type QueueAccessHandoff,
  dispatchQueueEventEffect,
  type QueueEventDispatcher,
  type QueueEventHandlers,
  type QueueEventInvalidError,
  QueueHandlerError,
  type UnknownQueueEventPolicy,
} from "@repo/queues"
import { Effect } from "effect"
import { ZodError } from "zod"

import { runPromiseEffectOrThrow } from "../../effect.js"
import { createQueueEventPayloadInvalidError } from "./errors.js"

export type ApiQueueEventDispatchError = DispatchQueueEventError | QueueEventInvalidError

export type ApiQueueEventDispatchEffect = Effect.Effect<
  DispatchQueueEventResult,
  ApiQueueEventDispatchError
>

export type ApiQueueEventDispatcher = QueueEventDispatcher & {
  readonly dispatchQueueEventEffect: (input: DispatchQueueEventInput) => ApiQueueEventDispatchEffect
}

export type CreateApiQueueEventDispatcherOptions = {
  accessHandoff?:
    | QueueAccessHandoff
    | ((
        input: Omit<DispatchQueueEventInput, "accessHandoff">
      ) => QueueAccessHandoff | null | undefined)
  handlers?: QueueEventHandlers
  unknownEventPolicy?: UnknownQueueEventPolicy
}

export function createApiQueueEventDispatcher(
  options: CreateApiQueueEventDispatcherOptions = {}
): ApiQueueEventDispatcher {
  const dispatchQueueEvent = (input: DispatchQueueEventInput) =>
    runPromiseEffectOrThrow(dispatchApiQueueEventEffect(input, options))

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
    Effect.catch((error: DispatchQueueEventError) => normalizeQueueDispatchError(error))
  )
})

function normalizeQueueDispatchError(
  error: DispatchQueueEventError
): Effect.Effect<never, ApiQueueEventDispatchError> {
  if (error instanceof QueueHandlerError && error.cause instanceof ZodError) {
    return Effect.fail(createQueueEventPayloadInvalidError(error.cause))
  }

  return Effect.fail(error)
}
