import {
  publishQueueEventEffect,
  queueEventNames,
  type PublishQueueEventError,
  type PublishQueueEventOptions,
  type PublishQueueEventResult,
} from "@repo/queues"
import { Effect } from "effect"

import { ProjectEventPublishError } from "./errors.js"

export type ProjectCreatedEventInput = {
  readonly projectId: string
}

export type ProjectEvents = {
  readonly publishProjectCreated: (input: ProjectCreatedEventInput) => Promise<void>
  readonly publishProjectCreatedEffect: (
    input: ProjectCreatedEventInput
  ) => Effect.Effect<void, ProjectEventPublishError>
}

export function createNoopProjectEvents(): ProjectEvents {
  return {
    publishProjectCreated: async () => undefined,
    publishProjectCreatedEffect: () => Effect.void,
  }
}

export function createQueueProjectEvents(options: PublishQueueEventOptions = {}): ProjectEvents {
  return {
    publishProjectCreated: (input) =>
      Effect.runPromise(publishProjectCreatedEffect(input, options)),
    publishProjectCreatedEffect: (input) => publishProjectCreatedEffect(input, options),
  }
}

export function publishProjectCreatedQueueEvent(
  input: ProjectCreatedEventInput,
  options: PublishQueueEventOptions = {}
): Promise<PublishQueueEventResult> {
  return Effect.runPromise(publishProjectCreatedQueueEventEffect(input, options))
}

export const publishProjectCreatedQueueEventEffect = Effect.fn(
  "api.projects.events.publishProjectCreated"
)(function* (input: ProjectCreatedEventInput, options: PublishQueueEventOptions = {}) {
  return yield* publishQueueEventEffect(
    {
      event: queueEventNames.project.created,
      payload: {
        projectId: input.projectId,
      },
    },
    options
  ).pipe(
    Effect.mapError((cause: PublishQueueEventError) => new ProjectEventPublishError({ cause }))
  )
})

const publishProjectCreatedEffect = Effect.fn("api.projects.events.publishProjectCreatedVoid")(
  function* (input: ProjectCreatedEventInput, options: PublishQueueEventOptions = {}) {
    yield* publishProjectCreatedQueueEventEffect(input, options)
  }
)
