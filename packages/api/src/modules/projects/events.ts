import {
  publishQueueEvent,
  queueEventNames,
  type PublishQueueEventOptions,
  type PublishQueueEventResult,
} from "@repo/queues"

export type ProjectCreatedEventInput = {
  readonly projectId: string
}

export type ProjectEvents = {
  readonly publishProjectCreated: (input: ProjectCreatedEventInput) => Promise<void>
}

export function createNoopProjectEvents(): ProjectEvents {
  return {
    publishProjectCreated: async () => undefined,
  }
}

export function createQueueProjectEvents(options: PublishQueueEventOptions = {}): ProjectEvents {
  return {
    async publishProjectCreated(input) {
      await publishProjectCreatedQueueEvent(input, options)
    },
  }
}

export function publishProjectCreatedQueueEvent(
  input: ProjectCreatedEventInput,
  options: PublishQueueEventOptions = {}
): Promise<PublishQueueEventResult> {
  return publishQueueEvent(
    {
      event: queueEventNames.project.created,
      payload: {
        projectId: input.projectId,
      },
    },
    options
  )
}
