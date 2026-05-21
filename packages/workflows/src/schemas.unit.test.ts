import { describe, expect, it } from "vitest"

import { parseWorkflowSchema, workflowIsoDateTimeStringSchema } from "./schemas.js"

describe("workflowIsoDateTimeStringSchema", () => {
  it("accepts UTC ISO datetime strings", () => {
    expect(parseWorkflowSchema(workflowIsoDateTimeStringSchema, "2026-05-20T00:00:00.000Z")).toBe(
      "2026-05-20T00:00:00.000Z"
    )
  })

  it("rejects non-UTC and invalid datetime strings", () => {
    expect(() =>
      parseWorkflowSchema(workflowIsoDateTimeStringSchema, "2026-05-20T00:00:00.000-05:00")
    ).toThrow(/UTC ISO datetime/)
    expect(() =>
      parseWorkflowSchema(workflowIsoDateTimeStringSchema, "2026-02-31T00:00:00.000Z")
    ).toThrow(/UTC ISO datetime/)
  })
})
