import { queueEventNames } from "@repo/queues"
import { describe, expect, it, vi } from "vitest"

import {
  createProjectCreatedQueueHandler,
  createProjectQueueHandlers,
  projectCreatedQueuePayloadSchema,
  type ProjectCreatedQueueHandler,
} from "./queues.js"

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

describe("project queue handlers", () => {
  it("registers the project.created handler under the shared event name", () => {
    const handlers = createProjectQueueHandlers()

    expect(handlers[queueEventNames.project.created]).toEqual(expect.any(Function))
  })

  it("validates project.created payloads", () => {
    expect(projectCreatedQueuePayloadSchema.parse({ projectId: "project_123" })).toEqual({
      projectId: "project_123",
    })
    expect(() => projectCreatedQueuePayloadSchema.parse({ projectId: "" })).toThrow(/projectId/)
  })

  it("dispatches the normalized project.created event to the injected handler", async () => {
    const onProjectCreated = vi.fn<ProjectCreatedQueueHandler>()
    const handler = createProjectCreatedQueueHandler({
      onProjectCreated,
    })

    await handler({
      envelope: {
        id: "evt_00000000-0000-4000-8000-000000000000",
        event: queueEventNames.project.created,
        occurredAt: "2026-05-19T00:00:00.000Z",
        payload: {
          projectId: "project_123",
        },
        version: 1,
      },
      metadata,
      receivedAt,
    })

    expect(onProjectCreated).toHaveBeenCalledWith({
      metadata,
      payload: {
        projectId: "project_123",
      },
      receivedAt,
    })
  })
})
