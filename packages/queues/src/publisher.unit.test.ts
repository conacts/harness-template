import { assert, describe, expect, it } from "@effect/vitest"
import { Effect } from "effect"
import { vi } from "vitest"

import { createQueuesEnv } from "./env.js"
import { queueEventNames } from "./events.js"
import {
  createPublishQueueEventRequest,
  createQueueSendOptions,
  publishQueueEvent,
  publishQueueEventEffect,
  type QueuePublisher,
} from "./publisher.js"
import { queueTopicNames } from "./topics.js"

describe("createPublishQueueEventRequest", () => {
  it("creates a queue publish request with a normalized event envelope", () => {
    expect(
      createPublishQueueEventRequest(
        {
          event: queueEventNames.workspace.created,
          payload: {
            workspaceId: "workspace_123",
          },
          idempotencyKey: "workspace_123_created",
          retentionSeconds: 120,
        },
        {
          createId: () => "evt_00000000-0000-4000-8000-000000000000",
          now: () => new Date("2026-05-19T00:00:00.000Z"),
        }
      )
    ).toEqual({
      body: {
        id: "evt_00000000-0000-4000-8000-000000000000",
        event: "workspace.created",
        version: 1,
        occurredAt: "2026-05-19T00:00:00.000Z",
        payload: {
          workspaceId: "workspace_123",
        },
      },
      options: {
        idempotencyKey: "workspace_123_created",
        retentionSeconds: 120,
      },
      topicName: queueTopicNames.workspaceEvents,
    })
  })

  it("uses the explicit topic before event-family routing", () => {
    expect(
      createPublishQueueEventRequest(
        {
          event: queueEventNames.workspace.created,
          topic: queueTopicNames.events,
        },
        {
          createId: () => "evt_00000000-0000-4000-8000-000000000000",
          now: () => new Date("2026-05-19T00:00:00.000Z"),
        }
      ).topicName
    ).toBe(queueTopicNames.events)
  })

  it("uses explicit topic prefixes before environment prefixes", () => {
    expect(
      createPublishQueueEventRequest(
        {
          event: queueEventNames.workspace.created,
        },
        {
          createId: () => "evt_00000000-0000-4000-8000-000000000000",
          now: () => new Date("2026-05-19T00:00:00.000Z"),
          queuesEnv: createQueuesEnv({
            QUEUE_TOPIC_PREFIX: "env-prefix",
          }),
          topicPrefix: "explicit-prefix",
        }
      ).topicName
    ).toBe("explicit-prefix-workspace-events")
  })

  it("allows callers to disable an environment topic prefix explicitly", () => {
    expect(
      createPublishQueueEventRequest(
        {
          event: queueEventNames.workspace.created,
        },
        {
          createId: () => "evt_00000000-0000-4000-8000-000000000000",
          now: () => new Date("2026-05-19T00:00:00.000Z"),
          queuesEnv: createQueuesEnv({
            QUEUE_TOPIC_PREFIX: "env-prefix",
          }),
          topicPrefix: null,
        }
      ).topicName
    ).toBe("workspace-events")
  })

  it("validates send option ranges", () => {
    expect(() =>
      createQueueSendOptions({
        event: queueEventNames.workspace.created,
        delaySeconds: 120,
        retentionSeconds: 60,
      })
    ).toThrow(/delaySeconds/)
    expect(() =>
      createQueueSendOptions({
        event: queueEventNames.workspace.created,
        retentionSeconds: 86_401,
      })
    ).toThrow(/86400/)
  })
})

describe("publishQueueEvent", () => {
  it.effect("publishes through the Effect API", () =>
    Effect.gen(function* () {
      const publisher = createPublisherStub()
      const result = yield* publishQueueEventEffect(
        {
          event: queueEventNames.workspace.created,
          payload: {
            workspaceId: "workspace_123",
          },
        },
        {
          createId: () => "evt_00000000-0000-4000-8000-000000000000",
          now: () => new Date("2026-05-19T00:00:00.000Z"),
          publisher,
        }
      )

      assert.deepStrictEqual(result, {
        messageId: "msg_123",
        event: {
          id: "evt_00000000-0000-4000-8000-000000000000",
          event: "workspace.created",
          version: 1,
          occurredAt: "2026-05-19T00:00:00.000Z",
          payload: {
            workspaceId: "workspace_123",
          },
        },
        topicName: queueTopicNames.workspaceEvents,
      })
    })
  )

  it("publishes through an injected publisher", async () => {
    const publisher = createPublisherStub()

    await expect(
      publishQueueEvent(
        {
          event: queueEventNames.workspace.created,
          payload: {
            workspaceId: "workspace_123",
          },
        },
        {
          createId: () => "evt_00000000-0000-4000-8000-000000000000",
          now: () => new Date("2026-05-19T00:00:00.000Z"),
          publisher,
        }
      )
    ).resolves.toEqual({
      messageId: "msg_123",
      event: {
        id: "evt_00000000-0000-4000-8000-000000000000",
        event: "workspace.created",
        version: 1,
        occurredAt: "2026-05-19T00:00:00.000Z",
        payload: {
          workspaceId: "workspace_123",
        },
      },
      topicName: queueTopicNames.workspaceEvents,
    })

    expect(publisher.send).toHaveBeenCalledWith(
      queueTopicNames.workspaceEvents,
      {
        id: "evt_00000000-0000-4000-8000-000000000000",
        event: "workspace.created",
        version: 1,
        occurredAt: "2026-05-19T00:00:00.000Z",
        payload: {
          workspaceId: "workspace_123",
        },
      },
      undefined
    )
  })
})

function createPublisherStub(): QueuePublisher {
  return {
    send: vi.fn<QueuePublisher["send"]>(async () => ({
      messageId: "msg_123",
    })),
  }
}
