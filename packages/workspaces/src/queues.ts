import { queueEventNames } from "@repo/queues"
import { z } from "zod"

import type { DispatchQueueEventInput, QueueEventHandler, QueueEventHandlers } from "@repo/queues"

export const workspaceCreatedQueuePayloadSchema = z.object({
  workspaceId: z.string().min(1),
})

export type WorkspaceCreatedQueuePayload = z.infer<typeof workspaceCreatedQueuePayloadSchema>

export type WorkspaceCreatedQueueEvent = {
  metadata: DispatchQueueEventInput["metadata"]
  payload: WorkspaceCreatedQueuePayload
  receivedAt: Date
}

export type WorkspaceCreatedQueueHandler = (
  event: WorkspaceCreatedQueueEvent
) => Promise<void> | void

export type CreateWorkspaceQueueHandlersOptions = {
  onWorkspaceCreated?: WorkspaceCreatedQueueHandler
}

export function createWorkspaceQueueHandlers(
  options: CreateWorkspaceQueueHandlersOptions = {}
): QueueEventHandlers {
  return {
    [queueEventNames.workspace.created]: createWorkspaceCreatedQueueHandler(options),
  }
}

export function createWorkspaceCreatedQueueHandler(
  options: CreateWorkspaceQueueHandlersOptions = {}
): QueueEventHandler {
  return async (input) => {
    const payload = workspaceCreatedQueuePayloadSchema.parse(input.envelope.payload)

    await options.onWorkspaceCreated?.({
      metadata: input.metadata,
      payload,
      receivedAt: input.receivedAt,
    })
  }
}
