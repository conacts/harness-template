import { createOrganizationInvitationReference } from "@repo/auth/invitation-reference"
import { describe, expect, it, vi } from "vitest"

import {
  loadOrganizationAccessSettings,
  OrganizationInvitationResolutionError,
  resolveOrganizationInvitationId,
} from "./organization-access-settings.server"

const organizationId = "org_123"
const invitationId = "invitation_secret_123"

describe("organization access settings loader", () => {
  it("loads active-organization members and strips raw invitation identifiers", async () => {
    const request = vi.fn<typeof fetch>(async (input) => {
      const url = new URL(input.toString())

      return url.pathname.endsWith("/list-members")
        ? Response.json({
            members: [
              {
                createdAt: "2030-01-01T00:00:00.000Z",
                id: "member_123",
                organizationId,
                role: "admin",
                user: {
                  email: "admin@example.test",
                  id: "user_123",
                  image: null,
                  name: "Harness Admin",
                },
                userId: "user_123",
              },
            ],
            total: 1,
          })
        : Response.json([
            {
              createdAt: "2030-01-01T00:00:00.000Z",
              email: "invitee@example.test",
              expiresAt: "2030-01-03T00:00:00.000Z",
              id: invitationId,
              organizationId,
              role: "member",
              status: "pending",
            },
          ])
    })

    const state = await loadOrganizationAccessSettings("session=redacted", organizationId, {
      apiUrl: "https://api.example.test",
      fetch: request,
      includeInvitations: true,
    })

    expect(state).toMatchObject({
      data: {
        invitations: [
          {
            email: "invitee@example.test",
            reference: createOrganizationInvitationReference(invitationId),
            status: "pending",
          },
        ],
        totalMembers: 1,
      },
      status: "ready",
    })
    expect(JSON.stringify(state)).not.toContain(invitationId)
    expect(request).toHaveBeenCalledTimes(2)
    for (const [, init] of request.mock.calls) {
      expect(init).toEqual({ cache: "no-store", headers: { cookie: "session=redacted" } })
    }
  })

  it("does not read invitation history for a role without invitation controls", async () => {
    const request = vi.fn<typeof fetch>(async () => Response.json({ members: [], total: 0 }))

    await expect(
      loadOrganizationAccessSettings("session=redacted", organizationId, {
        apiUrl: "https://api.example.test",
        fetch: request,
        includeInvitations: false,
      })
    ).resolves.toEqual({
      data: { invitations: [], members: [], totalMembers: 0 },
      status: "ready",
    })
    expect(request).toHaveBeenCalledTimes(1)
  })

  it("fails closed for authorization, malformed provider data, and network failure", async () => {
    const forbidden = await loadOrganizationAccessSettings("session=redacted", organizationId, {
      apiUrl: "https://api.example.test",
      fetch: async () => new Response(null, { status: 403 }),
      includeInvitations: false,
    })
    const malformed = await loadOrganizationAccessSettings("session=redacted", organizationId, {
      apiUrl: "https://api.example.test",
      fetch: async () => Response.json({ members: "invalid", total: 1 }),
      includeInvitations: false,
    })
    const unavailable = await loadOrganizationAccessSettings("session=redacted", organizationId, {
      apiUrl: "https://api.example.test",
      fetch: async () => {
        throw new Error("offline")
      },
      includeInvitations: false,
    })

    expect(forbidden).toEqual({ status: "unauthorized" })
    expect(malformed).toEqual({ status: "failure" })
    expect(unavailable).toEqual({ status: "failure" })
  })

  it("resolves a one-way invitation reference only inside the active organization", async () => {
    const reference = createOrganizationInvitationReference(invitationId)
    const request = vi.fn<typeof fetch>(async () =>
      Response.json([
        {
          createdAt: "2030-01-01T00:00:00.000Z",
          email: "invitee@example.test",
          expiresAt: "2030-01-03T00:00:00.000Z",
          id: invitationId,
          organizationId,
          role: "member",
          status: "pending",
        },
      ])
    )

    await expect(
      resolveOrganizationInvitationId("session=redacted", organizationId, reference, {
        apiUrl: "https://api.example.test",
        fetch: request,
      })
    ).resolves.toBe(invitationId)
    await expect(
      resolveOrganizationInvitationId("session=redacted", "org_other", reference, {
        apiUrl: "https://api.example.test",
        fetch: request,
      })
    ).resolves.toBeNull()
  })

  it.each([
    [403, "authorization"],
    [500, "failure"],
  ] as const)("classifies invitation lookup status %s as %s", async (status, reason) => {
    await expect(
      resolveOrganizationInvitationId("session=redacted", organizationId, "a".repeat(64), {
        apiUrl: "https://api.example.test",
        fetch: async () => new Response(null, { status }),
      })
    ).rejects.toMatchObject({
      name: OrganizationInvitationResolutionError.name,
      reason,
    })
  })
})
