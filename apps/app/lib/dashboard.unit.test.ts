import { describe, expect, it, vi } from "vitest"

import { loadDashboard } from "./dashboard"

const dashboard = {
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
} as const

describe("dashboard loader", () => {
  it("forwards only the browser cookie and accepts matching organization data", async () => {
    const request = vi.fn<typeof fetch>(async () => Response.json(dashboard))

    const state = await loadDashboard("better-auth.session_token=redacted", {
      apiUrl: "https://api.example.test",
      fetch: request,
      organizationId: "org_123",
    })

    expect(state).toEqual({ dashboard, status: "ready" })
    expect(request).toHaveBeenCalledWith(new URL("https://api.example.test/dashboard"), {
      cache: "no-store",
      headers: { cookie: "better-auth.session_token=redacted" },
    })
  })

  it.each([
    [401, "unauthenticated"],
    [403, "unauthorized"],
    [500, "failure"],
  ] as const)("maps HTTP %s to %s", async (status, expected) => {
    const state = await loadDashboard("", {
      apiUrl: "https://api.example.test",
      fetch: async () => Response.json({ error: "redacted" }, { status }),
      organizationId: "org_123",
    })

    expect(state).toEqual({ status: expected })
  })

  it("fails closed for cross-organization, malformed, invalid JSON, and network responses", async () => {
    const crossOrganization = await loadDashboard("", {
      apiUrl: "https://api.example.test",
      fetch: async () => Response.json({ ...dashboard, organizationId: "org_other" }),
      organizationId: "org_123",
    })
    const malformed = await loadDashboard("", {
      apiUrl: "https://api.example.test",
      fetch: async () => Response.json({ organizationId: "org_123" }),
      organizationId: "org_123",
    })
    const invalidJson = await loadDashboard("", {
      apiUrl: "https://api.example.test",
      fetch: async () => new Response("not-json"),
      organizationId: "org_123",
    })
    const unavailable = await loadDashboard("", {
      apiUrl: "https://api.example.test",
      fetch: async () => {
        throw new Error("offline")
      },
      organizationId: "org_123",
    })

    expect(crossOrganization).toEqual({ status: "failure" })
    expect(malformed).toEqual({ status: "failure" })
    expect(invalidJson).toEqual({ status: "failure" })
    expect(unavailable).toEqual({ status: "failure" })
  })
})
