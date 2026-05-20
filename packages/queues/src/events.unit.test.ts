import { describe, expect, it } from "vitest"

import {
  createQueueEventEnvelope,
  createQueueEventId,
  parseQueueEventEnvelope,
  queueEventNameSchema,
  queueEventNames,
} from "./events.js"

describe("queue events", () => {
  it("defines stable event names", () => {
    expect(queueEventNames.project.created).toBe("project.created")
    expect(queueEventNames.email.sendRequested).toBe("email.send_requested")
  })

  it("creates deterministic queue event ids when the UUID source is injected", () => {
    expect(createQueueEventId(() => "00000000-0000-4000-8000-000000000000")).toBe(
      "evt_00000000-0000-4000-8000-000000000000"
    )
  })

  it("creates a normalized queue event envelope", () => {
    expect(
      createQueueEventEnvelope(
        {
          event: queueEventNames.project.created,
          payload: {
            projectId: "project_123",
          },
        },
        {
          createId: () => "evt_00000000-0000-4000-8000-000000000000",
          now: () => new Date("2026-05-19T00:00:00.000Z"),
        }
      )
    ).toEqual({
      id: "evt_00000000-0000-4000-8000-000000000000",
      event: "project.created",
      version: 1,
      occurredAt: "2026-05-19T00:00:00.000Z",
      payload: {
        projectId: "project_123",
      },
    })
  })

  it("omits the payload field when no payload is provided", () => {
    expect(
      createQueueEventEnvelope(
        {
          event: queueEventNames.email.sendRequested,
        },
        {
          createId: () => "evt_00000000-0000-4000-8000-000000000000",
          now: () => new Date("2026-05-19T00:00:00.000Z"),
        }
      )
    ).toEqual({
      id: "evt_00000000-0000-4000-8000-000000000000",
      event: "email.send_requested",
      version: 1,
      occurredAt: "2026-05-19T00:00:00.000Z",
    })
  })

  it("accepts provider-agnostic dot-delimited event names", () => {
    expect(queueEventNameSchema.safeParse("project.created").success).toBe(true)
    expect(queueEventNameSchema.safeParse("email.send_requested").success).toBe(true)
  })

  it("rejects event names that are not normalized", () => {
    expect(queueEventNameSchema.safeParse("ProjectCreated").success).toBe(false)
    expect(queueEventNameSchema.safeParse("project-created").success).toBe(false)
  })

  it("rejects invalid envelopes", () => {
    expect(() =>
      parseQueueEventEnvelope({
        id: "bad_id",
        event: "project.created",
        version: 1,
        occurredAt: "2026-05-19T00:00:00.000Z",
      })
    ).toThrow(/evt_<uuid>/)
  })

  it("rejects event ids that are not UUID backed", () => {
    expect(() =>
      parseQueueEventEnvelope({
        id: "evt_not-a-uuid",
        event: "project.created",
        version: 1,
        occurredAt: "2026-05-19T00:00:00.000Z",
      })
    ).toThrow(/evt_<uuid>/)
  })
})
