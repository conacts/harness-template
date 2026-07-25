import { renderToStaticMarkup } from "react-dom/server"
import type { ApplicationSessionContext } from "@repo/auth"
import { describe, expect, it, vi } from "vitest"

import { OrganizationSelection } from "./organization-selection"

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn<() => void>() }),
}))
vi.mock("@/lib/organization-switch", () => ({
  setActiveOrganization: vi.fn<typeof import("@/lib/organization-switch").setActiveOrganization>(),
}))

const selectionRequiredContext = {
  actor: null,
  activeOrganization: null,
  organizations: [
    {
      id: "org_123",
      logo: null,
      name: "Harness Operations",
      slug: "harness-operations",
    },
    {
      id: "org_456",
      logo: null,
      name: "Review Team",
      slug: "review-team",
    },
  ],
  user: {
    email: "member@example.test",
    id: "user_123",
    image: null,
    name: "Harness Member",
  },
} satisfies ApplicationSessionContext

describe("organization selection", () => {
  it("offers remaining authorized organizations after stale active-organization recovery", () => {
    const markup = renderToStaticMarkup(
      <OrganizationSelection context={selectionRequiredContext} />
    )

    expect(markup).toContain("Choose an organization")
    expect(markup).toContain('data-variant="outline"')
    expect(markup).not.toContain('data-sidebar="menu-button"')
  })
})
