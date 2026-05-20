import type { MessageHandler, MessageMetadata } from "@vercel/queue"
import { describe, expect, it, vi } from "vitest"

import {
  createQueueEventDispatcher,
  createVercelQueueHandler,
  createVercelQueueNodeHandler,
  normalizeVercelQueueMetadata,
  type QueueEventDispatcher,
  type QueueEventHandler,
  type VercelQueueHandlerClient,
  type VercelQueueNodeHandlerClient,
} from "./consumer.js"
import { queueEventNames } from "./events.js"
import { QueueEventInvalidError, QueueEventUnhandledError } from "./errors.js"

const receivedAt = new Date("2026-05-19T00:00:00.000Z")
const metadata = {
  consumerGroup: "project-indexer",
  createdAt: new Date("2026-05-19T00:00:00.000Z"),
  deliveryCount: 1,
  expiresAt: new Date("2026-05-20T00:00:00.000Z"),
  messageId: "msg_123",
  region: "iad1",
  topicName: "project-events",
}

describe("createQueueEventDispatcher", () => {
  it("dispatches matching events to registered handlers", async () => {
    const handler = vi.fn<QueueEventHandler>()
    const service = createQueueEventDispatcher({
      handlers: {
        [queueEventNames.project.created]: handler,
      },
    })
    const input = {
      envelope: {
        id: "evt_00000000-0000-4000-8000-000000000000" as const,
        event: queueEventNames.project.created,
        version: 1,
        occurredAt: "2026-05-19T00:00:00.000Z",
        payload: {
          projectId: "project_123",
        },
      },
      metadata,
      receivedAt,
    }

    await expect(service.dispatchQueueEvent(input)).resolves.toEqual({
      accepted: true,
      event: queueEventNames.project.created,
      messageId: "msg_123",
      topicName: "project-events",
    })
    expect(handler).toHaveBeenCalledWith(input)
  })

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
      topicName: "project-events",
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
        event: queueEventNames.project.created,
        version: 1,
        occurredAt: "2026-05-19T00:00:00.000Z",
        payload: {
          projectId: "project_123",
        },
      },
      metadata
    )

    expect(dispatcher.dispatchQueueEvent).toHaveBeenCalledWith({
      envelope: {
        id: "evt_00000000-0000-4000-8000-000000000000",
        event: queueEventNames.project.created,
        version: 1,
        occurredAt: "2026-05-19T00:00:00.000Z",
        payload: {
          projectId: "project_123",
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

    await expect(queueClient.invoke({ event: "project.created" }, metadata)).rejects.toBeInstanceOf(
      QueueEventInvalidError
    )
    expect(dispatcher.dispatchQueueEvent).not.toHaveBeenCalled()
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
        event: queueEventNames.project.created,
        version: 1,
        occurredAt: "2026-05-19T00:00:00.000Z",
      },
      metadata
    )

    expect(dispatcher.dispatchQueueEvent).toHaveBeenCalledWith({
      envelope: {
        id: "evt_00000000-0000-4000-8000-000000000000",
        event: queueEventNames.project.created,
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
