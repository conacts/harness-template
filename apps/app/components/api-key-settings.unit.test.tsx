import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { ApiKeySettings } from "./api-key-settings"

const initialState = {
  apiKeys: [
    {
      configId: "org_test" as const,
      createdAt: "2026-07-21T06:00:00.000Z",
      enabled: true,
      expiresAt: "2030-08-20T06:00:00.000Z",
      id: "key_123",
      lastRequest: null,
      name: "CI key",
      permissions: { organization: ["read"] },
      prefix: "org_test_abcd",
      updatedAt: "2026-07-21T06:00:00.000Z",
    },
  ],
  status: "ready" as const,
}

describe("API key settings", () => {
  it("renders creation controls and redacted key metadata for an administrator", () => {
    const markup = renderToStaticMarkup(
      <ApiKeySettings
        canCreate
        canRevoke
        canUpdate
        initialState={initialState}
        membershipRole="admin"
      />
    )

    expect(markup).toContain("Create API key")
    expect(markup).toContain("CI key")
    expect(markup).toContain("org_test_abcd")
    expect(markup).toContain("Edit")
    expect(markup).toContain("Revoke")
    expect(markup).not.toContain("org_test_secret")
  })

  it("keeps metadata visible but removes mutation controls for a member", () => {
    const markup = renderToStaticMarkup(
      <ApiKeySettings
        canCreate={false}
        canRevoke={false}
        canUpdate={false}
        initialState={initialState}
        membershipRole="member"
      />
    )

    expect(markup).toContain(
      "Your member role can view API key metadata but cannot create, update, or revoke keys."
    )
    expect(markup).toContain("CI key")
    expect(markup).not.toContain("Create API key")
    expect(markup).toContain("Edit")
    expect(markup).toContain('disabled=""')
  })
})
