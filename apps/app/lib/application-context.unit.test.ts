import { describe, expect, it, vi } from "vitest"

import { loadApplicationContext } from "./application-context"

const context = {
  actor: {
    actorType: "user",
    membership: { id: "member_123", role: "member" },
    organizationId: "org_123",
    permissions: { organization: ["read"] },
    userId: "user_123",
  },
  activeOrganization: {
    id: "org_123",
    logo: null,
    name: "Harness Operations",
    slug: "harness-operations",
  },
  organizations: [
    {
      id: "org_123",
      logo: null,
      name: "Harness Operations",
      slug: "harness-operations",
    },
  ],
  user: {
    email: "member@example.test",
    id: "user_123",
    image: null,
    name: "Harness Member",
  },
} as const

describe("application context loader", () => {
  it("forwards only the browser cookie and validates authenticated context", async () => {
    const request = vi.fn<typeof fetch>(async () => Response.json(context))

    const state = await loadApplicationContext("better-auth.session_token=redacted", {
      apiUrl: "https://api.example.test",
      fetch: request,
    })

    expect(state).toEqual({ context, status: "authenticated" })
    expect(request).toHaveBeenCalledWith(
      new URL("https://api.example.test/identity/session/application-context"),
      {
        cache: "no-store",
        headers: { cookie: "better-auth.session_token=redacted" },
      }
    )
  })

  it("keeps a stale active organization recoverable through authorized choices", async () => {
    const selectionRequiredContext = {
      ...context,
      actor: null,
      activeOrganization: null,
      organizations: [
        {
          id: "org_456",
          logo: null,
          name: "Review Team",
          slug: "review-team",
        },
      ],
    }

    const state = await loadApplicationContext("better-auth.session_token=redacted", {
      apiUrl: "https://api.example.test",
      fetch: async () => Response.json(selectionRequiredContext),
    })

    expect(state).toEqual({ context: selectionRequiredContext, status: "authenticated" })
  })

  it.each([
    [401, "unauthenticated"],
    [403, "unauthorized"],
    [500, "failure"],
  ] as const)("maps HTTP %s to %s without returning protected data", async (status, expected) => {
    const state = await loadApplicationContext("", {
      apiUrl: "https://api.example.test",
      fetch: async () => Response.json({ error: "redacted" }, { status }),
    })

    expect(state).toEqual({ status: expected })
  })

  it("fails closed for malformed success responses and network failures", async () => {
    const malformed = await loadApplicationContext("", {
      apiUrl: "https://api.example.test",
      fetch: async () => Response.json({ user: { email: "not-an-email" } }),
    })
    const unavailable = await loadApplicationContext("", {
      apiUrl: "https://api.example.test",
      fetch: async () => {
        throw new Error("offline")
      },
    })

    expect(malformed).toEqual({ status: "failure" })
    expect(unavailable).toEqual({ status: "failure" })
  })

  it("fails closed when a successful response contains invalid JSON", async () => {
    const state = await loadApplicationContext("", {
      apiUrl: "https://api.example.test",
      fetch: async () => new Response("not-json", { status: 200 }),
    })

    expect(state).toEqual({ status: "failure" })
  })
})
