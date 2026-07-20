import { describe, expect, it, vi } from "vitest"

import { updateAccountSettings, updateOrganizationSettings } from "./settings-mutations"

describe("settings mutations", () => {
  it("normalizes and submits supported account fields", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 200 }))

    await expect(updateAccountSettings({ name: "  Harness Owner  " }, request)).resolves.toEqual({
      message: "Account profile updated.",
      status: "success",
      value: "Harness Owner",
    })
    expect(request).toHaveBeenCalledWith(
      "/api/auth/update-user",
      expect.objectContaining({
        body: JSON.stringify({ name: "Harness Owner" }),
        credentials: "same-origin",
        method: "POST",
      })
    )
  })

  it("validates organization input without touching the provider", async () => {
    const request = vi.fn<typeof fetch>()

    await expect(
      updateOrganizationSettings({ name: "   ", organizationId: "org_123" }, request)
    ).resolves.toEqual({
      message: "Enter an organization name.",
      status: "validation",
    })
    expect(request).not.toHaveBeenCalled()
  })

  it("maps denied and unavailable provider outcomes without optimistic success", async () => {
    const deniedRequest = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 403 }))
    const unavailableRequest = vi.fn<typeof fetch>().mockRejectedValue(new Error("offline"))

    await expect(
      updateOrganizationSettings(
        { name: "Denied Organization", organizationId: "org_123" },
        deniedRequest
      )
    ).resolves.toMatchObject({ status: "authorization" })
    await expect(
      updateAccountSettings({ name: "Unavailable Account" }, unavailableRequest)
    ).resolves.toEqual({
      message: "Settings are temporarily unavailable. Refresh to confirm whether the change saved.",
      status: "failure",
    })
  })

  it("returns actionable Better Auth validation messages", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json(
        {
          code: "ORGANIZATION_SLUG_ALREADY_TAKEN",
          message: "This organization value is already in use.",
        },
        { status: 409 }
      )
    )

    await expect(
      updateOrganizationSettings({ name: "Existing", organizationId: "org_123" }, request)
    ).resolves.toEqual({
      message: "This organization value is already in use.",
      status: "validation",
    })
  })
})
