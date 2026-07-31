import type { ApplicationOrganizationContext, ApplicationSessionContext } from "@repo/auth"
import { isValidElement, type ReactElement, type ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import Page from "./page"

const {
  loadApplicationContext,
  loadBillingSettings,
  loadOrganizationAccessSettings,
  loadOrganizationApiKeys,
} = vi.hoisted(() => ({
  loadApplicationContext:
    vi.fn<typeof import("@/lib/application-context").loadApplicationContext>(),
  loadBillingSettings: vi.fn<typeof import("@/lib/billing-settings").loadBillingSettings>(),
  loadOrganizationAccessSettings:
    vi.fn<
      typeof import("@/lib/organization-access-settings.server").loadOrganizationAccessSettings
    >(),
  loadOrganizationApiKeys: vi.fn<typeof import("@/lib/api-keys").loadOrganizationApiKeys>(),
}))

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ cookie: "better-auth.session_token=redacted" }),
}))
vi.mock("@/components/app-frame", () => ({ AppFrame: () => null }))
vi.mock("@/components/api-key-settings", () => ({ ApiKeySettings: () => null }))
vi.mock("@/components/application-status-card", () => ({ ApplicationStatusCard: () => null }))
vi.mock("@/components/billing-settings", () => ({ BillingSettings: () => null }))
vi.mock("@/components/organization-creation-card", () => ({
  OrganizationCreationCard: () => null,
}))
vi.mock("@/components/organization-access-settings", () => ({
  OrganizationAccessSettings: () => null,
}))
vi.mock("@/components/organization-selection", () => ({ OrganizationSelection: () => null }))
vi.mock("@/components/settings-forms", () => ({ SettingsForms: () => null }))
vi.mock("@/env", () => ({
  deploymentRuntime: { kind: "vercel" },
  env: {
    INGRESS_RATE_LIMIT_IDENTITY_SECRET: "test-trusted-ingress-secret-at-least-32-characters",
    NEXT_PUBLIC_API_URL: "https://api.settings.example.test",
  },
}))
vi.mock("@/lib/application-context", () => ({ loadApplicationContext }))
vi.mock("@/lib/api-keys", () => ({ loadOrganizationApiKeys }))
vi.mock("@/lib/billing-settings", () => ({ loadBillingSettings }))
vi.mock("@/lib/organization-access-settings.server", () => ({ loadOrganizationAccessSettings }))

const organizations = [
  { id: "org_alpha", logo: null, name: "Alpha", slug: "alpha" },
  { id: "org_beta", logo: null, name: "Beta", slug: "beta" },
] satisfies [ApplicationOrganizationContext, ApplicationOrganizationContext]

beforeEach(() => {
  loadApplicationContext.mockReset()
  loadBillingSettings.mockReset()
  loadOrganizationAccessSettings.mockReset()
  loadOrganizationApiKeys.mockReset()
  loadOrganizationAccessSettings.mockResolvedValue({
    data: { invitations: [], members: [], totalMembers: 0 },
    status: "ready",
  })
  loadBillingSettings.mockResolvedValue({ status: "no-subscription" })
  loadOrganizationApiKeys.mockResolvedValue({ apiKeys: [], status: "ready" })
})

describe("settings page organization state", () => {
  it("does not load protected settings data before an organization exists", async () => {
    loadApplicationContext.mockResolvedValue({
      context: {
        actor: null,
        activeOrganization: null,
        organizations: [],
        user: {
          email: "owner@example.test",
          id: "user_123",
          image: null,
          name: "Owner",
        },
      },
      status: "authenticated",
    })

    await Page()

    expect(loadBillingSettings).not.toHaveBeenCalled()
    expect(loadOrganizationAccessSettings).not.toHaveBeenCalled()
    expect(loadOrganizationApiKeys).not.toHaveBeenCalled()
  })

  it("changes the API-key client identity when the active organization changes", async () => {
    loadApplicationContext
      .mockResolvedValueOnce(authenticatedContext(organizations[0]))
      .mockResolvedValueOnce(authenticatedContext(organizations[1]))

    const alphaApiKeySettings = getApiKeySettings(await Page())
    const betaApiKeySettings = getApiKeySettings(await Page())

    expect(alphaApiKeySettings.key).toBe("org_alpha")
    expect(betaApiKeySettings.key).toBe("org_beta")
  })
})

function authenticatedContext(
  activeOrganization: ApplicationSessionContext["organizations"][number]
): { readonly context: ApplicationSessionContext; readonly status: "authenticated" } {
  return {
    context: {
      actor: {
        actorType: "user",
        membership: { id: `membership_${activeOrganization.id}`, role: "owner" },
        organizationId: activeOrganization.id,
        permissions: { apiKey: ["create", "delete", "update"] },
        userId: "user_123",
      },
      activeOrganization,
      organizations,
      user: {
        email: "owner@example.test",
        id: "user_123",
        image: null,
        name: "Owner",
      },
    },
    status: "authenticated",
  }
}

function getApiKeySettings(page: ReactElement<{ readonly children: ReactNode }>): ReactElement {
  const grid = page.props.children

  if (!isValidElement<{ readonly children: ReactNode }>(grid)) {
    throw new Error("Expected the settings page to render its settings grid")
  }

  const children = grid.props.children
  if (!isReactNodeArray(children)) {
    throw new Error("Expected the settings grid children to be an array")
  }

  const apiKeySettings = children[3]
  if (!isValidElement(apiKeySettings)) {
    throw new Error("Expected API key settings in the settings page")
  }
  return apiKeySettings
}

function isReactNodeArray(value: ReactNode): value is readonly ReactNode[] {
  return Array.isArray(value)
}
