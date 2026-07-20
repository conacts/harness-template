import { describe, expect, test } from "../test.js"
import { getDashboardStep } from "../steps/dashboard.js"

describe("dashboard organization overview journey", () => {
  test("reads the fixture workspace and its lifecycle audit through the live API", async ({
    scenario,
  }) => {
    const dashboard = await getDashboardStep(scenario.api)

    expect(dashboard.organizationId).toBe(scenario.organizationId)
    expect(dashboard.setupState).toBe("workspace_ready")
    expect(dashboard.workspaceTotal).toBe(1)
    expect(dashboard.workspaceIds).toEqual([scenario.workspaceId])
    expect(dashboard.activityActions).toContain("workspace.created")
  })
})
