import { queueEventNames } from "@repo/queues"
import { QueueEventInvalidError } from "@repo/queues"
import { assert, describe, expect, it, vi } from "@effect/vitest"
import { Effect } from "effect"
import { z } from "zod"

import { createApiQueueEventDispatcher } from "./service.js"
import type { QueueEventHandler } from "@repo/queues"

const metadata = {
  consumerGroup: "project-events",
  createdAt: new Date("2026-05-19T00:00:00.000Z"),
  deliveryCount: 1,
  expiresAt: new Date("2026-05-20T00:00:00.000Z"),
  messageId: "msg_123",
  region: "iad1",
  topicName: "project-events",
}
const receivedAt = new Date("2026-05-19T00:00:00.000Z")

describe("api queue event dispatcher", () => {
  it("dispatches matching events to registered handlers", async () => {
    const handler = vi.fn<QueueEventHandler>()
    const dispatcher = createApiQueueEventDispatcher({
      handlers: {
        [queueEventNames.project.created]: handler,
      },
    })
    const input = createDispatchInput()

    await expect(dispatcher.dispatchQueueEvent(input)).resolves.toEqual({
      accepted: true,
      event: queueEventNames.project.created,
      messageId: "msg_123",
      topicName: "project-events",
    })
    expect(handler).toHaveBeenCalledWith(input)
  })

  it.effect("dispatches matching events through the Effect API", () =>
    Effect.gen(function* () {
      const handler = vi.fn<QueueEventHandler>()
      const dispatcher = createApiQueueEventDispatcher({
        handlers: {
          [queueEventNames.project.created]: handler,
        },
      })
      const input = createDispatchInput()

      const result = yield* dispatcher.dispatchQueueEventEffect(input)

      assert.deepStrictEqual(result, {
        accepted: true,
        event: queueEventNames.project.created,
        messageId: "msg_123",
        topicName: "project-events",
      })
      expect(handler).toHaveBeenCalledWith(input)
    })
  )

  it("accepts unknown events by default", async () => {
    const dispatcher = createApiQueueEventDispatcher()

    await expect(
      dispatcher.dispatchQueueEvent(
        createDispatchInput({
          event: "external.synced",
        })
      )
    ).resolves.toEqual({
      accepted: true,
      event: "external.synced",
      messageId: "msg_123",
      topicName: "project-events",
    })
  })

  it("maps handler validation failures to queue event errors", async () => {
    const dispatcher = createApiQueueEventDispatcher({
      handlers: {
        [queueEventNames.project.created]: () => {
          z.object({ projectId: z.string() }).parse({})
        },
      },
    })

    const error = await dispatcher
      .dispatchQueueEvent(createDispatchInput())
      .catch((caught) => caught)

    expect(error).toBeInstanceOf(QueueEventInvalidError)
    expect((error as QueueEventInvalidError).issues).toEqual([
      {
        message: expect.any(String),
        path: ["projectId"],
      },
    ])
  })
})

function createDispatchInput(
  overrides: {
    event?: string
    payload?: unknown
  } = {}
) {
  return {
    envelope: {
      id: "evt_00000000-0000-4000-8000-000000000000" as const,
      event: overrides.event ?? queueEventNames.project.created,
      occurredAt: "2026-05-19T00:00:00.000Z",
      payload: overrides.payload ?? {
        projectId: "project_123",
      },
      version: 1,
    },
    metadata,
    receivedAt,
  }
}
