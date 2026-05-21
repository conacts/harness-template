import { describe, expect, it } from "vitest"

import { queueEventNames } from "./events.js"
import {
  getQueueTopicForEvent,
  parseQueueTopicName,
  queueTopicNames,
  resolveQueueTopicName,
} from "./topics.js"

describe("queue topics", () => {
  it("routes known event families to stable topics", () => {
    expect(getQueueTopicForEvent(queueEventNames.workspace.created)).toBe(
      queueTopicNames.workspaceEvents
    )
    expect(getQueueTopicForEvent(queueEventNames.email.sendRequested)).toBe(
      queueTopicNames.emailEvents
    )
    expect(getQueueTopicForEvent("external.synced")).toBe(queueTopicNames.events)
  })

  it("resolves an explicit prefix without mutating the base topic constant", () => {
    expect(resolveQueueTopicName(queueTopicNames.workspaceEvents, { prefix: "preview" })).toBe(
      "preview-workspace-events"
    )
    expect(queueTopicNames.workspaceEvents).toBe("workspace-events")
  })

  it("rejects topic names Vercel Queues will not accept", () => {
    expect(() => parseQueueTopicName("workspace.events")).toThrow(/Vercel Queue topic name/)
    expect(() => resolveQueueTopicName("workspace-events", { prefix: "preview.branch" })).toThrow(
      /Vercel Queue topic/
    )
  })
})
