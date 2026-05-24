import { describe, expect, it } from "vitest"

import {
  buildWorkspaceActorContext,
  buildWorkspaceRecord,
  workspaceRecordInputBuilder,
} from "./index.js"

describe("workspaces testing helpers", () => {
  it("builds workspace records and actor contexts", () => {
    const input = workspaceRecordInputBuilder()
      .forOrganization("org_demo")
      .name("Demo Workspace")
      .slug("demo")
      .description("Demo workspace")
      .build()
    const record = buildWorkspaceRecord(input)
    const actor = buildWorkspaceActorContext({
      organizationId: record.organizationId,
    })

    expect(record).toMatchObject({
      description: "Demo workspace",
      name: "Demo Workspace",
      organizationId: "org_demo",
      slug: "demo",
    })
    expect(actor.organizationId).toBe(record.organizationId)
  })
})
