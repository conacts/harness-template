import { describe, expect, it } from "vitest"

import { createWorkflowStarter } from "./service.js"

describe("createWorkflowStarter", () => {
  it("exposes workflow module starters", () => {
    const starter = createWorkflowStarter()
    expect(typeof starter.startOrganizationDigest).toBe("function")
    expect(typeof starter.startOrganizationDigestEffect).toBe("function")
    // Generator insertion point: workflow starter expectations.
  })
})
