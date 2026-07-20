import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { SettingsFormsView } from "./settings-forms"

describe("settings forms", () => {
  it("renders real account and organization values with unchanged saves disabled", () => {
    const markup = renderToStaticMarkup(
      <SettingsFormsView
        canUpdateOrganization
        identity={createIdentity()}
        refresh={vi.fn<() => void>()}
      />
    )

    expect(markup).toContain("Account profile")
    expect(markup).toContain('value="Harness Owner"')
    expect(markup).toContain('value="owner@example.test"')
    expect(markup).toContain("Organization profile")
    expect(markup).toContain('value="Harness Operations"')
    expect(markup).toContain('value="harness-operations"')
    expect(markup.match(/disabled=""/g)).toHaveLength(2)
  })

  it("disables organization controls for a read-only membership", () => {
    const markup = renderToStaticMarkup(
      <SettingsFormsView
        canUpdateOrganization={false}
        identity={{ ...createIdentity(), role: "member" }}
        refresh={vi.fn<() => void>()}
      />
    )

    expect(markup).toContain("Your member role can view this profile but cannot update it.")
    expect(markup).toContain('id="organization-name"')
    expect(markup.match(/disabled=""/g)?.length).toBeGreaterThanOrEqual(3)
  })
})

function createIdentity() {
  return {
    organization: {
      id: "org_123",
      logo: null,
      name: "Harness Operations",
      slug: "harness-operations",
    },
    role: "admin",
    user: {
      email: "owner@example.test",
      image: null,
      name: "Harness Owner",
    },
  }
}
