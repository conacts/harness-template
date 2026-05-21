import { describe, expect, it, vi } from "vitest"
import { Effect } from "effect"

import {
  createApiQueueConsumer,
  createApiQueueNodeConsumer,
  defaultQueueRetry,
  defaultQueueVisibilityTimeoutSeconds,
  maxQueueDeliveryAttempts,
} from "./consumer.js"
import type { ApiQueueEventDispatcher } from "./service.js"
import type {
  QueueMessageMetadata,
  VercelQueueHandlerClient,
  VercelQueueNodeHandlerClient,
} from "@repo/queues"

type QueueMessageHandler = Parameters<VercelQueueHandlerClient["handleCallback"]>[0]

const metadata = {
  consumerGroup: "workspace-events",
  createdAt: new Date("2026-05-19T00:00:00.000Z"),
  deliveryCount: 1,
  expiresAt: new Date("2026-05-20T00:00:00.000Z"),
  messageId: "msg_123",
  region: "iad1",
  topicName: "workspace-events",
} satisfies QueueMessageMetadata

describe("api queue consumer", () => {
  it("wires the Vercel queue callback with API dispatcher defaults", async () => {
    const dispatcher = createDispatcherStub()
    const queueClient = createQueueClientStub()

    const callback = createApiQueueConsumer({
      dispatcher,
      queueClient,
    })

    expect(callback).toBe(queueClient.callback)
    expect(queueClient.handleCallback).toHaveBeenCalledWith(expect.any(Function), {
      retry: defaultQueueRetry,
      visibilityTimeoutSeconds: defaultQueueVisibilityTimeoutSeconds,
    })

    await queueClient.invoke(
      {
        id: "evt_00000000-0000-4000-8000-000000000000",
        event: "workspace.created",
        occurredAt: "2026-05-19T00:00:00.000Z",
        payload: {
          workspaceId: "workspace_123",
        },
        version: 1,
      },
      metadata
    )

    expect(dispatcher.dispatchQueueEvent).toHaveBeenCalledWith({
      envelope: {
        id: "evt_00000000-0000-4000-8000-000000000000",
        event: "workspace.created",
        occurredAt: "2026-05-19T00:00:00.000Z",
        payload: {
          workspaceId: "workspace_123",
        },
        version: 1,
      },
      metadata,
      receivedAt: expect.any(Date),
    })
  })

  it("acknowledges messages after the max delivery attempt", () => {
    expect(
      defaultQueueRetry(new Error("failed"), {
        ...metadata,
        deliveryCount: maxQueueDeliveryAttempts,
      })
    ).toEqual({
      acknowledge: true,
    })
  })

  it("uses bounded exponential retry delays before the max delivery attempt", () => {
    expect(defaultQueueRetry(new Error("failed"), metadata)).toEqual({
      afterSeconds: 10,
    })
  })
})

describe("api queue node consumer", () => {
  it("wires the node callback for build output API queue functions", () => {
    const dispatcher = createDispatcherStub()
    const queueClient = createNodeQueueClientStub()

    const callback = createApiQueueNodeConsumer({
      dispatcher,
      queueClient,
    })

    expect(callback).toBe(queueClient.callback)
    expect(queueClient.handleNodeCallback).toHaveBeenCalledWith(expect.any(Function), {
      retry: defaultQueueRetry,
      visibilityTimeoutSeconds: defaultQueueVisibilityTimeoutSeconds,
    })
  })
})

function createDispatcherStub(): ApiQueueEventDispatcher {
  const dispatchQueueEvent = vi.fn<ApiQueueEventDispatcher["dispatchQueueEvent"]>(
    async (input) => ({
      accepted: true,
      event: input.envelope.event,
      messageId: input.metadata.messageId,
      topicName: input.metadata.topicName,
    })
  )

  return {
    dispatchQueueEvent,
    dispatchQueueEventEffect: vi.fn<ApiQueueEventDispatcher["dispatchQueueEventEffect"]>((input) =>
      Effect.promise(() => dispatchQueueEvent(input))
    ),
  }
}

function createNodeQueueClientStub(): VercelQueueNodeHandlerClient & {
  callback: ReturnType<VercelQueueNodeHandlerClient["handleNodeCallback"]>
} {
  const callback = async () => undefined

  return {
    callback,
    handleNodeCallback: vi.fn<
      (
        handler: QueueMessageHandler,
        options?: unknown
      ) => ReturnType<VercelQueueNodeHandlerClient["handleNodeCallback"]>
    >(() => callback) as unknown as VercelQueueNodeHandlerClient["handleNodeCallback"],
  }
}

function createQueueClientStub(): VercelQueueHandlerClient & {
  callback: ReturnType<VercelQueueHandlerClient["handleCallback"]>
  invoke: QueueMessageHandler
} {
  let capturedHandler: QueueMessageHandler | undefined
  const callback = async () => new Response(null, { status: 204 })

  return {
    callback,
    handleCallback: vi.fn<
      (
        handler: QueueMessageHandler,
        options?: unknown
      ) => ReturnType<VercelQueueHandlerClient["handleCallback"]>
    >((handler) => {
      capturedHandler = handler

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
