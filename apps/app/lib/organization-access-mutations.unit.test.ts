import { describe, expect, it, vi } from "vitest"

import { mutateOrganizationAccess } from "./organization-access-mutations"

describe("organization access mutations", () => {
  it("submits a bounded organization mutation and reports success", async () => {
    const request = vi.fn<typeof fetch>(async () => Response.json({ status: "success" }))

    await expect(
      mutateOrganizationAccess(
        {
          action: "invite",
          email: "invitee@example.test",
          organizationId: "org_123",
          role: "member",
        },
        request
      )
    ).resolves.toEqual({ message: "Invitation sent.", status: "success" })
    expect(request).toHaveBeenCalledWith(
      "/auth/organization-settings",
      expect.objectContaining({
        body: JSON.stringify({
          action: "invite",
          email: "invitee@example.test",
          organizationId: "org_123",
          role: "member",
        }),
        credentials: "same-origin",
        method: "POST",
      })
    )
  })

  it.each([
    [403, "authorization"],
    [422, "validation"],
    [503, "failure"],
  ] as const)("maps provider status %s without optimistic success", async (status, expected) => {
    const result = await mutateOrganizationAccess(
      {
        action: "remove-member",
        memberId: "member_123",
        organizationId: "org_123",
      },
      async () => new Response(null, { status })
    )

    expect(result.status).toBe(expected)
  })

  it("reports an interrupted request as unknown rather than success", async () => {
    const result = await mutateOrganizationAccess(
      {
        action: "cancel-invitation",
        organizationId: "org_123",
        reference: "a".repeat(64),
      },
      async () => {
        throw new Error("offline")
      }
    )

    expect(result).toMatchObject({ status: "failure" })
    expect(result.message).toContain("confirm whether the change saved")
  })
})
