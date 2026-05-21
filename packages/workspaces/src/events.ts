import {
  publishQueueEventEffect,
  queueEventNames,
  type PublishQueueEventError,
  type PublishQueueEventOptions,
  type PublishQueueEventResult,
} from "@repo/queues"
import { Effect } from "effect"

import { runPromiseEffectOrThrow } from "./effect.js"
import { WorkspaceEventPublishError } from "./errors.js"

export type WorkspaceCreatedEventInput = {
  readonly workspaceId: string
}

export type WorkspaceEvents = {
  readonly publishWorkspaceCreatedEffect: (
    input: WorkspaceCreatedEventInput
  ) => Effect.Effect<void, WorkspaceEventPublishError>
}

export function createNoopWorkspaceEvents(): WorkspaceEvents {
  return {
    publishWorkspaceCreatedEffect: () => Effect.void,
  }
}

export function createQueueWorkspaceEvents(
  options: PublishQueueEventOptions = {}
): WorkspaceEvents {
  return {
    publishWorkspaceCreatedEffect: (input) => publishWorkspaceCreatedEffect(input, options),
  }
}

export function publishWorkspaceCreatedQueueEvent(
  input: WorkspaceCreatedEventInput,
  options: PublishQueueEventOptions = {}
): Promise<PublishQueueEventResult> {
  return runPromiseEffectOrThrow(publishWorkspaceCreatedQueueEventEffect(input, options))
}

export const publishWorkspaceCreatedQueueEventEffect = Effect.fn(
  "workspaces.events.publishCreated"
)(function* (input: WorkspaceCreatedEventInput, options: PublishQueueEventOptions = {}) {
  return yield* publishQueueEventEffect(
    {
      event: queueEventNames.workspace.created,
      payload: {
        workspaceId: input.workspaceId,
      },
    },
    options
  ).pipe(
    Effect.mapError((cause: PublishQueueEventError) => new WorkspaceEventPublishError({ cause }))
  )
})

const publishWorkspaceCreatedEffect = Effect.fn("workspaces.events.publishCreatedVoid")(function* (
  input: WorkspaceCreatedEventInput,
  options: PublishQueueEventOptions = {}
) {
  yield* publishWorkspaceCreatedQueueEventEffect(input, options)
})
