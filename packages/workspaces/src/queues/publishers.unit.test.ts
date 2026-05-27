import { queueEventNames, queueTopicNames, type QueuePublisher } from "@repo/queues"
import { Effect } from "effect"
import { describe, expect, it, vi } from "vitest"

import {
  createVercelWorkspaceQueuePublisher,
  publishWorkspaceCreatedQueueEvent,
} from "./publishers.js"

describe("workspace queue publishers", () => {
  it("publishes workspace.created through the Vercel Queues envelope", async () => {
    const publisher = createQueuePublisherStub()

    await expect(
      publishWorkspaceCreatedQueueEvent(
        {
          idempotencyKey: "workspace.created:workspace_123",
          workspaceId: "workspace_123",
        },
        {
          createId: () => "evt_00000000-0000-4000-8000-000000000000",
          now: () => new Date("2026-05-19T00:00:00.000Z"),
          publisher,
        }
      )
    ).resolves.toMatchObject({
      event: {
        event: queueEventNames.workspace.created,
        payload: {
          workspaceId: "workspace_123",
        },
      },
      messageId: "msg_123",
      topicName: queueTopicNames.workspaceEvents,
    })
    expect(publisher.send).toHaveBeenCalledWith(
      queueTopicNames.workspaceEvents,
      {
        id: "evt_00000000-0000-4000-8000-000000000000",
        event: queueEventNames.workspace.created,
        occurredAt: "2026-05-19T00:00:00.000Z",
        payload: {
          workspaceId: "workspace_123",
        },
        version: 1,
      },
      {
        idempotencyKey: "workspace.created:workspace_123",
      }
    )
  })

  it("creates a workspace event publisher for service injection", async () => {
    const publisher = createQueuePublisherStub()
    const queuePublisher = createVercelWorkspaceQueuePublisher({
      createId: () => "evt_00000000-0000-4000-8000-000000000000",
      now: () => new Date("2026-05-19T00:00:00.000Z"),
      publisher,
    })

    await Effect.runPromise(
      queuePublisher.publishWorkspaceCreatedEffect({
        idempotencyKey: "workspace.created:workspace_123",
        workspaceId: "workspace_123",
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
