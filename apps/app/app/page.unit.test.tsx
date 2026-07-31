import type { ApplicationSessionContext } from "@repo/auth"
import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

import Page from "./page"

const { loadApplicationContext, loadDashboard } = vi.hoisted(() => ({
  loadApplicationContext:
    vi.fn<typeof import("@/lib/application-context").loadApplicationContext>(),
  loadDashboard: vi.fn<typeof import("@/lib/dashboard").loadDashboard>(),
}))

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ cookie: "better-auth.session_token=redacted" }),
}))
vi.mock(
  "@/components/application-status-card",
  async () => import("../components/application-status-card")
)
vi.mock("@/components/app-frame", () => ({ AppFrame: () => null }))
vi.mock("@/components/organization-creation-card", () => ({
  OrganizationCreationCard: () => <div>Create your organization</div>,
}))
vi.mock("@/components/organization-dashboard", () => ({ OrganizationDashboard: () => null }))
vi.mock("@/components/organization-selection", () => ({ OrganizationSelection: () => null }))
vi.mock("@/env", () => ({
  deploymentRuntime: { kind: "vercel" },
  env: {
    INGRESS_RATE_LIMIT_IDENTITY_SECRET: "test-trusted-ingress-secret-at-least-32-characters",
    NEXT_PUBLIC_API_URL: "https://api.dashboard.example.test",
  },
}))
vi.mock("@/lib/application-context", () => ({ loadApplicationContext }))
vi.mock("@/lib/dashboard", () => ({ loadDashboard }))

const organization = {
  id: "org_123",
  logo: null,
  name: "Acme",
  slug: "acme",
}

const context = {
  actor: {
    actorType: "user",
    membership: { id: "membership_123", role: "owner" },
    organizationId: organization.id,
    permissions: {},
    userId: "user_123",
  },
  activeOrganization: organization,
  organizations: [organization],
  user: {
    email: "owner@example.test",
    id: "user_123",
    image: null,
    name: "Owner",
  },
} satisfies ApplicationSessionContext

beforeEach(() => {
  loadApplicationContext.mockReset()
  loadDashboard.mockReset()
})

describe("dashboard page failure states", () => {
  it("offers self-serve organization creation without loading protected dashboard data", async () => {
    loadApplicationContext.mockResolvedValue({
      context: {
        ...context,
        actor: null,
        activeOrganization: null,
        organizations: [],
      },
      status: "authenticated",
    })

    const markup = renderToStaticMarkup(await Page())

    expect(markup).toContain("Create your organization")
    expect(loadDashboard).not.toHaveBeenCalled()
  })

  it("reports dashboard data failure after application context succeeds", async () => {
    loadApplicationContext.mockResolvedValue({ context, status: "authenticated" })
    loadDashboard.mockResolvedValue({ status: "failure" })

    const markup = renderToStaticMarkup(await Page())

    expect(markup).toContain("Dashboard unavailable")
    expect(markup).toContain("account and organization are available")
    expect(markup).not.toContain("Application context unavailable")
    expect(loadDashboard).toHaveBeenCalledOnce()
    const dashboardCall = loadDashboard.mock.calls[0]
    expect(dashboardCall?.[0]).toBe("better-auth.session_token=redacted")
    expect(dashboardCall?.[1]).toMatchObject({
      apiUrl: "https://api.dashboard.example.test",
      organizationId: organization.id,
    })
    expect(dashboardCall?.[1].trustedHeaders).toBeInstanceOf(Headers)
  })

  it("keeps application context failure distinct and skips the dashboard read", async () => {
    loadApplicationContext.mockResolvedValue({ status: "failure" })

    const markup = renderToStaticMarkup(await Page())

    expect(markup).toContain("Application context unavailable")
    expect(markup).not.toContain("Dashboard unavailable")
    expect(loadDashboard).not.toHaveBeenCalled()
  })
})
