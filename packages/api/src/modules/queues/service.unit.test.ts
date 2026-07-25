import { queueEventNames } from "@repo/queues"
import { QueueEventInvalidError } from "@repo/queues"
import { QueueHandlerError } from "@repo/queues"
import { assert, describe, expect, it, vi } from "@effect/vitest"
import { Effect } from "effect"
import { z } from "zod"

import { createApiQueueEventDispatcher } from "./service.js"
import type { QueueEventHandler } from "@repo/queues"

const metadata = {
  consumerGroup: "workspace-events",
  createdAt: new Date("2026-05-19T00:00:00.000Z"),
  deliveryCount: 1,
  expiresAt: new Date("2026-05-20T00:00:00.000Z"),
  messageId: "msg_123",
  region: "iad1",
  topicName: "workspace-events",
}
const receivedAt = new Date("2026-05-19T00:00:00.000Z")

describe("api queue event dispatcher", () => {
  it("dispatches matching events to registered handlers", async () => {
    const handler = vi.fn<QueueEventHandler>()
    const dispatcher = createApiQueueEventDispatcher({
      handlers: {
        [queueEventNames.workspace.created]: handler,
      },
    })
    const input = createDispatchInput()

    await expect(dispatcher.dispatchQueueEvent(input)).resolves.toEqual({
      accepted: true,
      event: queueEventNames.workspace.created,
      messageId: "msg_123",
      topicName: "workspace-events",
    })
    expect(handler).toHaveBeenCalledWith({
      ...input,
      accessHandoff: null,
    })
  })

  it.effect("dispatches matching events through the Effect API", () =>
    Effect.gen(function* () {
      const handler = vi.fn<QueueEventHandler>()
      const dispatcher = createApiQueueEventDispatcher({
        handlers: {
          [queueEventNames.workspace.created]: handler,
        },
      })
      const input = createDispatchInput()

      const result = yield* dispatcher.dispatchQueueEventEffect(input)

      assert.deepStrictEqual(result, {
        accepted: true,
        event: queueEventNames.workspace.created,
        messageId: "msg_123",
        topicName: "workspace-events",
      })
      expect(handler).toHaveBeenCalledWith({
        ...input,
        accessHandoff: null,
      })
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
      topicName: "workspace-events",
    })
  })

  it("maps handler validation failures to queue event errors", async () => {
    const dispatcher = createApiQueueEventDispatcher({
      handlers: {
        [queueEventNames.workspace.created]: () => {
          z.object({ workspaceId: z.string() }).parse({})
        },
      },
    })

    const error = await dispatcher
      .dispatchQueueEvent(createDispatchInput())
      .catch((caught: unknown) => caught)

    expect(error).toBeInstanceOf(QueueEventInvalidError)

    if (!(error instanceof QueueEventInvalidError)) {
      throw new Error("Expected QueueEventInvalidError.")
    }

    expect(error.issues).toEqual([
      {
        message: expect.any(String),
        path: ["workspaceId"],
      },
    ])
  })

  it.effect("preserves non-validation handler failures as typed queue handler errors", () =>
    Effect.gen(function* () {
      const cause = new Error("handler failed")
      const dispatcher = createApiQueueEventDispatcher({
        handlers: {
          [queueEventNames.workspace.created]: () => {
            throw cause
          },
        },
      })

      const error = yield* Effect.flip(dispatcher.dispatchQueueEventEffect(createDispatchInput()))

      assert.instanceOf(error, QueueHandlerError)
      assert.strictEqual(error.cause, cause)
      assert.strictEqual(error.event, queueEventNames.workspace.created)
      assert.strictEqual(error.messageId, "msg_123")
      assert.strictEqual(error.topicName, "workspace-events")
    })
  )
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
      event: overrides.event ?? queueEventNames.workspace.created,
      occurredAt: "2026-05-19T00:00:00.000Z",
      payload: overrides.payload ?? {
        workspaceId: "workspace_123",
      },
      version: 1,
    },
    metadata,
    receivedAt,
  }
}
