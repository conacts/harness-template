import type { MessageHandler, MessageMetadata } from "@vercel/queue"
import { assert, describe, expect, it, vi } from "@effect/vitest"
import { Effect } from "effect"

import {
  createQueueEventDispatcher,
  createVercelQueueHandler,
  createVercelQueueNodeHandler,
  dispatchQueueEventEffect,
  normalizeVercelQueueMetadata,
  type QueueEventDispatcher,
  type QueueEventHandler,
  type VercelQueueHandlerClient,
  type VercelQueueNodeHandlerClient,
} from "./consumer.js"
import { queueEventNames } from "./events.js"
import { QueueEventInvalidError, QueueEventUnhandledError, QueueHandlerError } from "./errors.js"

const receivedAt = new Date("2026-05-19T00:00:00.000Z")
const metadata = {
  consumerGroup: "workspace-indexer",
  createdAt: new Date("2026-05-19T00:00:00.000Z"),
  deliveryCount: 1,
  expiresAt: new Date("2026-05-20T00:00:00.000Z"),
  messageId: "msg_123",
  region: "iad1",
  topicName: "workspace-events",
}

describe("createQueueEventDispatcher", () => {
  it("dispatches matching events to registered handlers", async () => {
    const handler = vi.fn<QueueEventHandler>()
    const service = createQueueEventDispatcher({
      handlers: {
        [queueEventNames.workspace.created]: handler,
      },
    })
    const input = {
      envelope: {
        id: "evt_00000000-0000-4000-8000-000000000000" as const,
        event: queueEventNames.workspace.created,
        version: 1,
        occurredAt: "2026-05-19T00:00:00.000Z",
        payload: {
          workspaceId: "workspace_123",
        },
      },
      metadata,
      receivedAt,
    }

    await expect(service.dispatchQueueEvent(input)).resolves.toEqual({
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

  it("threads verified access handoff metadata into protected handlers", async () => {
    const handler = vi.fn<QueueEventHandler>()
    const accessHandoff = {
      authorization: {
        actor: {
          organizationId: "org_123",
          systemId: "workspace-events-consumer",
          type: "system",
          workspaceId: "workspace_123",
        },
        allowedActionIds: ["workspaces.update"],
        permissionGrants: [{ permissions: ["update"], resource: "workspace" }],
      },
      organizationId: "org_123",
      workspaceId: "workspace_123",
    }
    const service = createQueueEventDispatcher({
      accessHandoff,
      handlers: {
        [queueEventNames.workspace.created]: handler,
      },
    })
    const input = {
      envelope: {
        id: "evt_00000000-0000-4000-8000-000000000000" as const,
        event: queueEventNames.workspace.created,
        version: 1,
        occurredAt: "2026-05-19T00:00:00.000Z",
        payload: {
          workspaceId: "workspace_123",
        },
      },
      metadata,
      receivedAt,
    }

    await service.dispatchQueueEvent(input)

    expect(handler).toHaveBeenCalledWith({
      ...input,
      accessHandoff,
    })
  })

  it.effect("lets protected handlers fail before mutation when access handoff is missing", () =>
    Effect.gen(function* () {
      let mutationAttempted = false
      const error = yield* Effect.flip(
        dispatchQueueEventEffect(
          {
            envelope: {
              id: "evt_00000000-0000-4000-8000-000000000000",
              event: queueEventNames.workspace.created,
              version: 1,
              occurredAt: "2026-05-19T00:00:00.000Z",
              payload: {
                workspaceId: "workspace_123",
              },
            },
            metadata,
            receivedAt,
          },
          {
            handlers: {
              [queueEventNames.workspace.created]: (input) => {
                if (!input.accessHandoff) {
                  throw new Error("Verified queue access handoff is required.")
                }

                mutationAttempted = true
              },
            },
          }
        )
      )

      assert.instanceOf(error, QueueHandlerError)
      assert.strictEqual(mutationAttempted, false)
    })
  )

  it("accepts unknown events by default", async () => {
    const service = createQueueEventDispatcher()

    await expect(
      service.dispatchQueueEvent({
        envelope: {
          id: "evt_00000000-0000-4000-8000-000000000000",
          event: "external.synced",
          version: 1,
          occurredAt: "2026-05-19T00:00:00.000Z",
        },
        metadata,
        receivedAt,
      })
    ).resolves.toEqual({
      accepted: true,
      event: "external.synced",
      messageId: "msg_123",
      topicName: "workspace-events",
    })
  })

  it("can reject unknown events for strict consumers", async () => {
    const service = createQueueEventDispatcher({
      unknownEventPolicy: "reject",
    })

    await expect(
      service.dispatchQueueEvent({
        envelope: {
          id: "evt_00000000-0000-4000-8000-000000000000",
          event: "external.synced",
          version: 1,
          occurredAt: "2026-05-19T00:00:00.000Z",
        },
        metadata,
        receivedAt,
      })
    ).rejects.toBeInstanceOf(QueueEventUnhandledError)
  })

  it.effect("wraps handler failures with queue metadata", () =>
    Effect.gen(function* () {
      const cause = new Error("handler failed")
      const error = yield* Effect.flip(
        dispatchQueueEventEffect(
          {
            envelope: {
              id: "evt_00000000-0000-4000-8000-000000000000",
              event: queueEventNames.workspace.created,
              version: 1,
              occurredAt: "2026-05-19T00:00:00.000Z",
            },
            metadata,
            receivedAt,
          },
          {
            handlers: {
              [queueEventNames.workspace.created]: () => {
                throw cause
              },
            },
          }
        )
      )

      assert.instanceOf(error, QueueHandlerError)
      assert.strictEqual(error.cause, cause)
      assert.strictEqual(error.event, queueEventNames.workspace.created)
      assert.strictEqual(error.messageId, "msg_123")
      assert.strictEqual(error.topicName, "workspace-events")
    })
  )
})

describe("normalizeVercelQueueMetadata", () => {
  it("normalizes SDK metadata into the package contract", () => {
    expect(normalizeVercelQueueMetadata(metadata satisfies MessageMetadata)).toEqual(metadata)
  })
})

describe("createVercelQueueHandler", () => {
  it("wires the SDK callback to the queue event dispatcher", async () => {
    const dispatcher = createDispatcherStub()
    const queueClient = createQueueClientStub()

    const callback = createVercelQueueHandler({
      dispatcher,
      now: () => receivedAt,
      queueClient,
    })

    expect(callback).toBe(queueClient.callback)
    expect(queueClient.handleCallback).toHaveBeenCalledOnce()

    await queueClient.invoke(
      {
        id: "evt_00000000-0000-4000-8000-000000000000",
        event: queueEventNames.workspace.created,
        version: 1,
        occurredAt: "2026-05-19T00:00:00.000Z",
        payload: {
          workspaceId: "workspace_123",
        },
      },
      metadata
    )

    expect(dispatcher.dispatchQueueEvent).toHaveBeenCalledWith({
      envelope: {
        id: "evt_00000000-0000-4000-8000-000000000000",
        event: queueEventNames.workspace.created,
        version: 1,
        occurredAt: "2026-05-19T00:00:00.000Z",
        payload: {
          workspaceId: "workspace_123",
        },
      },
      metadata,
      receivedAt,
    })
  })

  it("rejects malformed Vercel Queue messages before dispatch", async () => {
    const dispatcher = createDispatcherStub()
    const queueClient = createQueueClientStub()

    createVercelQueueHandler({
      dispatcher,
      queueClient,
    })

    await expect(
      queueClient.invoke({ event: "workspace.created" }, metadata)
    ).rejects.toBeInstanceOf(QueueEventInvalidError)
    expect(dispatcher.dispatchQueueEvent).not.toHaveBeenCalled()
  })

  it("normalizes injected dispatcher failures before leaving the SDK callback", async () => {
    const cause = new Error("dispatcher failed")
    const dispatcher: QueueEventDispatcher = {
      dispatchQueueEvent: vi.fn<QueueEventDispatcher["dispatchQueueEvent"]>(async () => {
        throw cause
      }),
    }
    const queueClient = createQueueClientStub()

    createVercelQueueHandler({
      dispatcher,
      queueClient,
    })

    let error: unknown

    try {
      await queueClient.invoke(
        {
          id: "evt_00000000-0000-4000-8000-000000000000",
          event: queueEventNames.workspace.created,
          version: 1,
          occurredAt: "2026-05-19T00:00:00.000Z",
        },
        metadata
      )
    } catch (caught) {
      error = caught
    }

    expect(error).toBeInstanceOf(QueueHandlerError)

    if (!(error instanceof QueueHandlerError)) {
      throw new Error("Expected QueueHandlerError.")
    }

    expect(error.cause).toBe(cause)
    expect(error.event).toBe(queueEventNames.workspace.created)
    expect(error.messageId).toBe("msg_123")
    expect(error.topicName).toBe("workspace-events")
  })

  it("preserves strict unknown-event rejections from the default dispatcher", async () => {
    const queueClient = createQueueClientStub()

    createVercelQueueHandler({
      queueClient,
      unknownEventPolicy: "reject",
    })

    await expect(
      queueClient.invoke(
        {
          id: "evt_00000000-0000-4000-8000-000000000000",
          event: "external.synced",
          version: 1,
          occurredAt: "2026-05-19T00:00:00.000Z",
        },
        metadata
      )
    ).rejects.toBeInstanceOf(QueueEventUnhandledError)
  })
})

describe("createVercelQueueNodeHandler", () => {
  it("wires the SDK node callback to the queue event dispatcher", async () => {
    const dispatcher = createDispatcherStub()
    const queueClient = createNodeQueueClientStub()

    const callback = createVercelQueueNodeHandler({
      dispatcher,
      now: () => receivedAt,
      queueClient,
    })

    expect(callback).toBe(queueClient.callback)
    expect(queueClient.handleNodeCallback).toHaveBeenCalledOnce()

    await queueClient.invoke(
      {
        id: "evt_00000000-0000-4000-8000-000000000000",
        event: queueEventNames.workspace.created,
        version: 1,
        occurredAt: "2026-05-19T00:00:00.000Z",
      },
      metadata
    )

    expect(dispatcher.dispatchQueueEvent).toHaveBeenCalledWith({
      envelope: {
        id: "evt_00000000-0000-4000-8000-000000000000",
        event: queueEventNames.workspace.created,
        version: 1,
        occurredAt: "2026-05-19T00:00:00.000Z",
      },
      metadata,
      receivedAt,
    })
  })
})

function createDispatcherStub(): QueueEventDispatcher {
  return {
    dispatchQueueEvent: vi.fn<QueueEventDispatcher["dispatchQueueEvent"]>(async (input) => ({
      accepted: true,
      event: input.envelope.event,
      messageId: input.metadata.messageId,
      topicName: input.metadata.topicName,
    })),
  }
}

function createNodeQueueClientStub(): VercelQueueNodeHandlerClient & {
  callback: ReturnType<VercelQueueNodeHandlerClient["handleNodeCallback"]>
  invoke: MessageHandler<unknown>
} {
  let capturedHandler: MessageHandler<unknown> | undefined
  const callback = async () => undefined

  return {
    callback,
    handleNodeCallback: vi.fn<
      (
        handler: MessageHandler<unknown>
      ) => ReturnType<VercelQueueNodeHandlerClient["handleNodeCallback"]>
    >((handler) => {
      capturedHandler = handler as MessageHandler<unknown>

      return callback
    }) as unknown as VercelQueueNodeHandlerClient["handleNodeCallback"],
    invoke: async (message, callbackMetadata) => {
      if (!capturedHandler) {
        throw new Error("Expected handleNodeCallback to capture a message handler.")
      }

      await capturedHandler(message, callbackMetadata)
    },
  }
}

function createQueueClientStub(): VercelQueueHandlerClient & {
  callback: ReturnType<VercelQueueHandlerClient["handleCallback"]>
  invoke: MessageHandler<unknown>
} {
  let capturedHandler: MessageHandler<unknown> | undefined
  const callback = async () => new Response(null, { status: 204 })

  return {
    callback,
    handleCallback: vi.fn<
      (handler: MessageHandler<unknown>) => ReturnType<VercelQueueHandlerClient["handleCallback"]>
    >((handler) => {
      capturedHandler = handler as MessageHandler<unknown>

      return callback
    }) as unknown as VercelQueueHandlerClient["handleCallback"],
    invoke: async (message, callbackMetadata) => {
      if (!capturedHandler) {
        throw new Error("Expected handleCallback to capture a message handler.")
      }

      await capturedHandler(message, callbackMetadata)
    },
  }
}
