import {
  publishQueueEventEffect,
  queueEventNames,
  type PublishQueueEventError,
  type PublishQueueEventOptions,
  type PublishQueueEventResult,
} from "@repo/queues"
import { Effect } from "effect"

import { WorkspaceQueuePublishError } from "../errors.js"
import { runPromiseEffectOrThrow } from "../effect.js"

export type WorkspaceCreatedQueuePublishInput = {
  readonly idempotencyKey?: string
  readonly workspaceId: string
}

export type WorkspaceQueuePublisher = {
  readonly publishWorkspaceCreatedEffect: (
    input: WorkspaceCreatedQueuePublishInput
  ) => Effect.Effect<void, WorkspaceQueuePublishError>
}

export function createNoopWorkspaceQueuePublisher(): WorkspaceQueuePublisher {
  return {
    publishWorkspaceCreatedEffect: () => Effect.void,
  }
}

export function createVercelWorkspaceQueuePublisher(
  options: PublishQueueEventOptions = {}
): WorkspaceQueuePublisher {
  return {
    publishWorkspaceCreatedEffect: (input) => publishWorkspaceCreatedEffect(input, options),
  }
}

export function publishWorkspaceCreatedQueueEvent(
  input: WorkspaceCreatedQueuePublishInput,
  options: PublishQueueEventOptions = {}
): Promise<PublishQueueEventResult> {
  return runPromiseEffectOrThrow(publishWorkspaceCreatedQueueEventEffect(input, options))
}

export const publishWorkspaceCreatedQueueEventEffect = Effect.fn(
  "workspaces.queues.publishCreated"
)(function* (input: WorkspaceCreatedQueuePublishInput, options: PublishQueueEventOptions = {}) {
  return yield* publishQueueEventEffect(
    {
      event: queueEventNames.workspace.created,
      payload: {
        workspaceId: input.workspaceId,
      },
      idempotencyKey: input.idempotencyKey,
    },
    options
  ).pipe(
    Effect.mapError((cause: PublishQueueEventError) => new WorkspaceQueuePublishError({ cause }))
  )
})

const publishWorkspaceCreatedEffect = Effect.fn("workspaces.queues.publishCreatedVoid")(function* (
  input: WorkspaceCreatedQueuePublishInput,
  options: PublishQueueEventOptions = {}
) {
  yield* publishWorkspaceCreatedQueueEventEffect(input, options)
})
