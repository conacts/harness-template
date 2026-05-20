import { queueEventNames } from "@repo/queues"
import { z } from "zod"

import type { DispatchQueueEventInput, QueueEventHandler, QueueEventHandlers } from "@repo/queues"

export const projectCreatedQueuePayloadSchema = z.object({
  projectId: z.string().min(1),
})

export type ProjectCreatedQueuePayload = z.infer<typeof projectCreatedQueuePayloadSchema>

export type ProjectCreatedQueueEvent = {
  metadata: DispatchQueueEventInput["metadata"]
  payload: ProjectCreatedQueuePayload
  receivedAt: Date
}

export type ProjectCreatedQueueHandler = (event: ProjectCreatedQueueEvent) => Promise<void> | void

export type CreateProjectQueueHandlersOptions = {
  onProjectCreated?: ProjectCreatedQueueHandler
}

export function createProjectQueueHandlers(
  options: CreateProjectQueueHandlersOptions = {}
): QueueEventHandlers {
  return {
    [queueEventNames.project.created]: createProjectCreatedQueueHandler(options),
  }
}

export function createProjectCreatedQueueHandler(
  options: CreateProjectQueueHandlersOptions = {}
): QueueEventHandler {
  return async (input) => {
    const payload = projectCreatedQueuePayloadSchema.parse(input.envelope.payload)

    await options.onProjectCreated?.({
      metadata: input.metadata,
      payload,
      receivedAt: input.receivedAt,
    })
  }
}
