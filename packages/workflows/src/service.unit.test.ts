import { describe, expect, it } from "vitest"

import { createWorkflowStarter } from "./service.js"

describe("createWorkflowStarter", () => {
  it("exposes workflow module starters", () => {
    expect(createWorkflowStarter()).toEqual({
      startOrganizationDigest: expect.any(Function),
      startOrganizationDigestEffect: expect.any(Function),
      // Generator insertion point: workflow starter expectations.
    })
  })
})
