import { queueEventNames, queueTopicNames, type QueuePublisher } from "@repo/queues"
import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import { createQueueProjectEvents, publishProjectCreatedQueueEvent } from "./events.js"

describe("project events", () => {
  it("publishes project.created through the Vercel Queues envelope", async () => {
    const publisher = createQueuePublisherStub()

    await expect(
      publishProjectCreatedQueueEvent(
        {
          projectId: "project_123",
        },
        {
          createId: () => "evt_00000000-0000-4000-8000-000000000000",
          now: () => new Date("2026-05-19T00:00:00.000Z"),
          publisher,
        }
      )
    ).resolves.toMatchObject({
      event: {
        event: queueEventNames.project.created,
        payload: {
          projectId: "project_123",
        },
      },
      messageId: "msg_123",
      topicName: queueTopicNames.projectEvents,
    })
    expect(publisher.send).toHaveBeenCalledWith(
      queueTopicNames.projectEvents,
      {
        id: "evt_00000000-0000-4000-8000-000000000000",
        event: queueEventNames.project.created,
        occurredAt: "2026-05-19T00:00:00.000Z",
        payload: {
          projectId: "project_123",
        },
        version: 1,
      },
      undefined
    )
  })

  it("creates a project event publisher for service injection", async () => {
    const publisher = createQueuePublisherStub()
    const events = createQueueProjectEvents({
      createId: () => "evt_00000000-0000-4000-8000-000000000000",
      now: () => new Date("2026-05-19T00:00:00.000Z"),
      publisher,
    })

    await Effect.runPromise(
      events.publishProjectCreatedEffect({
        projectId: "project_123",
      })
    )

    expect(publisher.send).toHaveBeenCalledOnce()
  })
})

function createQueuePublisherStub(): QueuePublisher {
  return {
    send: vi.fn<QueuePublisher["send"]>(async () => ({
      messageId: "msg_123",
    })),
  }
}
