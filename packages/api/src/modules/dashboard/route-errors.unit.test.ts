import { WorkspaceOrganizationRequiredError } from "@repo/workspaces"
import { describe, expect, it } from "vitest"

import { DashboardOrganizationRequiredError, DashboardReadError } from "./errors.js"
import { toDashboardApiError } from "./route-errors.js"

describe("dashboard route errors", () => {
  it.each([
    [new DashboardOrganizationRequiredError(), 403, "DASHBOARD_ORGANIZATION_REQUIRED"],
    [
      new DashboardReadError({ cause: new Error("unavailable"), operation: "read" }),
      500,
      "DASHBOARD_READ_FAILED",
    ],
    [new WorkspaceOrganizationRequiredError(), 403, "WORKSPACE_ORGANIZATION_REQUIRED"],
  ] as const)("maps %s to a stable API error", (error, status, code) => {
    expect(toDashboardApiError(error)).toMatchObject({ code, status })
  })
})
