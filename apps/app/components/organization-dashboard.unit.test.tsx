import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import type { Dashboard } from "@/lib/dashboard"
import { OrganizationDashboard } from "./organization-dashboard"

const organization = {
  id: "org_123",
  logo: null,
  name: "Harness Operations",
  slug: "harness-operations",
}

const populatedDashboard = {
  membershipRole: "admin",
  organizationId: "org_123",
  recentActivity: [
    {
      action: "workspace.created",
      id: "audit_123",
      occurredAt: "2026-07-19T00:00:00.000Z",
      outcome: "success",
      resourceId: "workspace_123",
      resourceType: "workspace",
    },
  ],
  setupState: "workspace_ready",
  workspaces: {
    recent: [
      {
        id: "workspace_123",
        name: "Control Plane",
        slug: "control-plane",
        updatedAt: "2026-07-19T00:00:00.000Z",
      },
    ],
    total: 1,
  },
} satisfies Dashboard

describe("organization dashboard", () => {
  it("renders only real organization, workspace, membership, and audit values", () => {
    const markup = renderToStaticMarkup(
      <OrganizationDashboard dashboard={populatedDashboard} organization={organization} />
    )

    expect(markup).toContain("Harness Operations")
    expect(markup).toContain("admin")
    expect(markup).toContain("Control Plane")
    expect(markup).toContain("Workspace Created")
    expect(markup).toContain("workspace_123")
    expect(markup).not.toContain("Export")
    expect(markup).not.toContain("Open run")
    expect(markup).not.toContain(">24<")
    expect(markup).not.toContain("Email digest workflow")
  })

  it("renders a useful zero-data organization state without optional provider claims", () => {
    const dashboard = {
      ...populatedDashboard,
      recentActivity: [],
      setupState: "needs_workspace",
      workspaces: { recent: [], total: 0 },
    } satisfies Dashboard
    const markup = renderToStaticMarkup(
      <OrganizationDashboard dashboard={dashboard} organization={organization} />
    )

    expect(markup).toContain("No workspaces yet")
    expect(markup).toContain("Create the first workspace")
    expect(markup).toContain("No activity recorded")
    expect(markup).not.toContain("Billing")
    expect(markup).not.toContain("Invitations")
  })
})
