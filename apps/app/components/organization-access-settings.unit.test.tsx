import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

import { OrganizationAccessSettingsView } from "./organization-access-settings"

describe("organization access settings", () => {
  it("renders member controls and opaque invitation history for an administrator", () => {
    const markup = renderToStaticMarkup(
      <OrganizationAccessSettingsView
        actor={{ role: "admin", userId: "user_admin" }}
        canCancelInvitations
        canInvite
        canRemoveMembers
        canUpdateMembers
        organizationId="org_123"
        refresh={vi.fn<() => void>()}
        state={createReadyState()}
      />
    )

    expect(markup).toContain("Harness Admin")
    expect(markup).toContain("Harness Member")
    expect(markup).toContain("invitee@example.test")
    expect(markup).toContain("Send invitation")
    expect(markup).toContain("Cancel")
    expect(markup).not.toContain("invitation_secret")
    expect(markup).not.toContain('<option value="owner"')
  })

  it("renders invitation dates in UTC when the host timezone crosses a day boundary", () => {
    const previousTimezone = process.env.TZ
    process.env.TZ = "America/Chicago"

    try {
      const markup = renderToStaticMarkup(
        <OrganizationAccessSettingsView
          actor={{ role: "admin", userId: "user_admin" }}
          canCancelInvitations
          canInvite
          canRemoveMembers
          canUpdateMembers
          organizationId="org_123"
          refresh={vi.fn<() => void>()}
          state={createReadyState()}
        />
      )

      expect(markup).toContain("Jan 1, 2030")
      expect(markup).not.toContain("Dec 31, 2029")
    } finally {
      if (previousTimezone) {
        process.env.TZ = previousTimezone
      } else {
        delete process.env.TZ
      }
    }
  })

  it("grants owner-only controls to an actor with a composite owner role", () => {
    const state = createReadyState()
    const ownerMember = state.data.members[0]

    if (!ownerMember) {
      throw new Error("Expected the organization fixture to include an owner target")
    }

    const markup = renderToStaticMarkup(
      <OrganizationAccessSettingsView
        actor={{ role: "owner,admin", userId: "user_owner" }}
        canCancelInvitations
        canInvite
        canRemoveMembers
        canUpdateMembers
        organizationId="org_123"
        refresh={vi.fn<() => void>()}
        state={{
          ...state,
          data: {
            ...state.data,
            members: [
              {
                ...ownerMember,
                role: "owner",
                user: { ...ownerMember.user, name: "Harness Owner" },
              },
            ],
            totalMembers: 1,
          },
        }}
      />
    )

    const ownerRoleSelect = markup.match(/<select[^>]*id="member-role-member_admin"[^>]*>/)?.[0]
    const removeOwnerButton = markup.match(
      /<button[^>]*aria-label="Remove Harness Owner"[^>]*>/
    )?.[0]

    expect(markup).toContain('value="owner"')
    expect(ownerRoleSelect).toBeDefined()
    expect(ownerRoleSelect).not.toContain('disabled=""')
    expect(removeOwnerButton).toBeDefined()
    expect(removeOwnerButton).not.toContain('disabled=""')
  })

  it("gives a member a read-only roster without invitation history", () => {
    const markup = renderToStaticMarkup(
      <OrganizationAccessSettingsView
        actor={{ role: "member", userId: "user_member" }}
        canCancelInvitations={false}
        canInvite={false}
        canRemoveMembers={false}
        canUpdateMembers={false}
        organizationId="org_123"
        refresh={vi.fn<() => void>()}
        state={{
          ...createReadyState(),
          data: { ...createReadyState().data, invitations: [] },
        }}
      />
    )

    expect(markup).toContain("Your member role can view members but cannot change access.")
    expect(markup).toContain("Your member role cannot create or manage invitations.")
    expect(markup).not.toContain("Invitations</div>")
    expect(markup.match(/disabled=""/g)?.length).toBeGreaterThanOrEqual(6)
  })

  it("renders an honest failure when access data cannot be loaded", () => {
    const markup = renderToStaticMarkup(
      <OrganizationAccessSettingsView
        actor={{ role: "admin", userId: "user_admin" }}
        canCancelInvitations
        canInvite
        canRemoveMembers
        canUpdateMembers
        organizationId="org_123"
        refresh={vi.fn<() => void>()}
        state={{ status: "failure" }}
      />
    )

    expect(markup).toContain("Organization access could not be loaded")
  })
})

function createReadyState() {
  return {
    data: {
      invitations: [
        {
          createdAt: "2030-01-01T00:00:00.000Z",
          email: "invitee@example.test",
          expired: false,
          expiresAt: "2030-01-01T00:30:00.000Z",
          reference: "a".repeat(64),
          role: "member",
          status: "pending" as const,
        },
      ],
      members: [
        {
          createdAt: "2030-01-01T00:00:00.000Z",
          id: "member_admin",
          organizationId: "org_123",
          role: "admin",
          user: {
            email: "admin@example.test",
            id: "user_admin",
            image: null,
            name: "Harness Admin",
          },
          userId: "user_admin",
        },
        {
          createdAt: "2030-01-01T00:00:00.000Z",
          id: "member_user",
          organizationId: "org_123",
          role: "member",
          user: {
            email: "member@example.test",
            id: "user_member",
            image: null,
            name: "Harness Member",
          },
          userId: "user_member",
        },
      ],
      totalMembers: 2,
    },
    status: "ready" as const,
  }
}
