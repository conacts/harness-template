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
    expect(getQueueTopicForEvent(queueEventNames.project.created)).toBe(
      queueTopicNames.projectEvents
    )
    expect(getQueueTopicForEvent(queueEventNames.email.sendRequested)).toBe(
      queueTopicNames.emailEvents
    )
    expect(getQueueTopicForEvent("external.synced")).toBe(queueTopicNames.events)
  })

  it("resolves an explicit prefix without mutating the base topic constant", () => {
    expect(resolveQueueTopicName(queueTopicNames.projectEvents, { prefix: "preview" })).toBe(
      "preview-project-events"
    )
    expect(queueTopicNames.projectEvents).toBe("project-events")
  })

  it("rejects topic names Vercel Queues will not accept", () => {
    expect(() => parseQueueTopicName("project.events")).toThrow(/Vercel Queue topic name/)
    expect(() => resolveQueueTopicName("project-events", { prefix: "preview.branch" })).toThrow(
      /Vercel Queue topic/
    )
  })
})
