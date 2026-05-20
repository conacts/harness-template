import { describe, expect, it } from "vitest"

import { organizationDigestWorkflow } from "./workflow.js"

describe("organizationDigestWorkflow", () => {
  it("completes the organization digest workflow", async () => {
    await expect(
      organizationDigestWorkflow({
        requestedAt: "2026-05-20T00:00:00.000Z",
        trigger: "cron",
      })
    ).resolves.toEqual({
      digestId: null,
      organizationsScanned: 0,
      status: "completed",
    })
  })
})
