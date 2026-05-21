import { queueEventNames } from "@repo/queues"
import { describe, expect, it, vi } from "vitest"

import {
  createWorkspaceCreatedQueueHandler,
  createWorkspaceQueueHandlers,
  workspaceCreatedQueuePayloadSchema,
  type WorkspaceCreatedQueueHandler,
} from "./handlers.js"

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

describe("workspace queue handlers", () => {
  it("registers the workspace.created handler under the shared event name", () => {
    const handlers = createWorkspaceQueueHandlers()

    expect(handlers[queueEventNames.workspace.created]).toEqual(expect.any(Function))
  })

  it("validates workspace.created payloads", () => {
    expect(workspaceCreatedQueuePayloadSchema.parse({ workspaceId: "workspace_123" })).toEqual({
      workspaceId: "workspace_123",
    })
    expect(() => workspaceCreatedQueuePayloadSchema.parse({ workspaceId: "" })).toThrow(
      /workspaceId/
    )
  })

  it("dispatches the normalized workspace.created event to the injected handler", async () => {
    const onWorkspaceCreated = vi.fn<WorkspaceCreatedQueueHandler>()
    const handler = createWorkspaceCreatedQueueHandler({
      onWorkspaceCreated,
    })

    await handler({
      envelope: {
        id: "evt_00000000-0000-4000-8000-000000000000",
        event: queueEventNames.workspace.created,
        occurredAt: "2026-05-19T00:00:00.000Z",
        payload: {
          workspaceId: "workspace_123",
        },
        version: 1,
      },
      metadata,
      receivedAt,
    })

    expect(onWorkspaceCreated).toHaveBeenCalledWith({
      metadata,
      payload: {
        workspaceId: "workspace_123",
      },
      receivedAt,
    })
  })
})
