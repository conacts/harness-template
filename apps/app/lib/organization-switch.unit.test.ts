import { describe, expect, it, vi } from "vitest"

import { setActiveOrganization } from "./organization-switch"

describe("active organization switching", () => {
  it("persists the selected organization through the same-origin Better Auth boundary", async () => {
    const request = vi.fn<typeof fetch>(async () => Response.json({ id: "org_456" }))

    await setActiveOrganization("org_456", request)

    expect(request).toHaveBeenCalledWith("/api/auth/organization/set-active", {
      body: JSON.stringify({ organizationId: "org_456" }),
      credentials: "same-origin",
      headers: {
        "content-type": "application/json",
      },
      method: "POST",
    })
  })

  it("fails loudly when Better Auth rejects the selection", async () => {
    await expect(
      setActiveOrganization("org_unauthorized", async () =>
        Response.json({ error: "forbidden" }, { status: 403 })
      )
    ).rejects.toThrow("Active organization could not be changed.")
  })
})
