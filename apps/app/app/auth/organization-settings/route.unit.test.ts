import { afterEach, describe, expect, it, vi } from "vitest"

import { POST } from "./route"

const { env, invitationId, invitationReference, resolution } = vi.hoisted(() => ({
  env: {
    INGRESS_RATE_LIMIT_IDENTITY_SECRET: "test-trusted-ingress-secret-at-least-32-characters",
    NEXT_PUBLIC_API_URL: "https://api.example.test",
    NEXT_PUBLIC_APP_URL: "https://app.example.test",
  } as const,
  invitationId: "invitation_secret_123",
  invitationReference: "a".repeat(64),
  resolution: { error: null as Error | null },
}))

vi.mock("../../../env", () => ({ deploymentRuntime: { kind: "vercel" }, env }))
vi.mock("../../../lib/organization-access-settings.server", () => ({
  OrganizationInvitationResolutionError: class OrganizationInvitationResolutionError extends Error {
    constructor(readonly reason: "authorization" | "failure") {
      super("resolution failed")
    }
  },
  resolveOrganizationInvitationId: async (
    _cookie: string,
    _organizationId: string,
    reference: string
  ) => {
    if (resolution.error) {
      throw resolution.error
    }

    return reference === invitationReference ? invitationId : null
  },
}))

afterEach(() => {
  resolution.error = null
  vi.unstubAllGlobals()
})

describe("organization settings browser adapter", () => {
  it("forwards only the supported mutation fields and strips provider output", async () => {
    const providerRequest = vi.fn<typeof fetch>(async () =>
      Response.json({ id: invitationId, token: "must-not-reach-browser" })
    )
    vi.stubGlobal("fetch", providerRequest)

    const request = createRequest({
      action: "invite",
      email: "Invitee@Example.Test",
      organizationId: "org_123",
      role: "member",
    })
    request.headers.set("authorization", "Bearer must-not-be-forwarded")
    request.headers.set("x-api-key", "must-not-be-forwarded")

    const response = await POST(request)

    expect(providerRequest).toHaveBeenCalledWith(
      new URL("/api/auth/organization/invite-member", env.NEXT_PUBLIC_API_URL),
      expect.objectContaining({
        body: JSON.stringify({
          email: "invitee@example.test",
          organizationId: "org_123",
          role: "member",
        }),
        cache: "no-store",
        method: "POST",
        redirect: "manual",
      })
    )
    const forwardedHeaders = new Headers(providerRequest.mock.calls[0]?.[1]?.headers)
    expect(forwardedHeaders.get("content-type")).toBe("application/json")
    expect(forwardedHeaders.get("cookie")).toBe("better-auth.session_token=redacted")
    expect(forwardedHeaders.get("origin")).toBe("https://app.example.test")
    expect(forwardedHeaders.get("x-request-id")).toBe("browser-settings-123")
    const responseBody = await response.text()
    expect(JSON.parse(responseBody)).toEqual({ status: "success" })
    expect(responseBody).not.toContain(invitationId)
  })

  it("resolves an opaque cancellation reference server-side", async () => {
    const providerRequest = vi.fn<typeof fetch>(async () => Response.json({ ok: true }))
    vi.stubGlobal("fetch", providerRequest)

    const response = await POST(
      createRequest({
        action: "cancel-invitation",
        organizationId: "org_123",
        reference: invitationReference,
      })
    )

    expect(response.status).toBe(200)
    expect(providerRequest).toHaveBeenCalledWith(
      new URL("/api/auth/organization/cancel-invitation", env.NEXT_PUBLIC_API_URL),
      expect.objectContaining({ body: JSON.stringify({ invitationId }) })
    )
  })

  it("accepts the configured canonical origin behind a local worktree proxy", async () => {
    const providerRequest = vi.fn<typeof fetch>(async () => Response.json({ ok: true }))
    vi.stubGlobal("fetch", providerRequest)
    const request = createRequest({
      action: "remove-member",
      memberId: "member_123",
      organizationId: "org_123",
    })

    const proxiedRequest = new Request("https://localhost:3752/auth/organization-settings", request)
    const response = await POST(proxiedRequest)

    expect(response.status).toBe(200)
    expect(providerRequest).toHaveBeenCalledOnce()
  })

  it("rejects cross-origin, unauthenticated, malformed, and unknown-reference requests", async () => {
    const providerRequest = vi.fn<typeof fetch>()
    vi.stubGlobal("fetch", providerRequest)
    const crossOrigin = createRequest({
      action: "remove-member",
      memberId: "member_123",
      organizationId: "org_123",
    })
    crossOrigin.headers.set("origin", "https://attacker.example")
    const noCookie = createRequest({
      action: "remove-member",
      memberId: "member_123",
      organizationId: "org_123",
    })
    noCookie.headers.delete("cookie")

    await expect(POST(crossOrigin)).resolves.toMatchObject({ status: 403 })
    await expect(POST(noCookie)).resolves.toMatchObject({ status: 401 })
    await expect(
      POST(createRequest({ action: "unsupported", organizationId: "org_123" }))
    ).resolves.toMatchObject({ status: 422 })
    await expect(
      POST(
        createRequest({
          action: "cancel-invitation",
          organizationId: "org_123",
          reference: "b".repeat(64),
        })
      )
    ).resolves.toMatchObject({ status: 422 })
    expect(providerRequest).not.toHaveBeenCalled()
  })

  it.each([
    [403, 403],
    [409, 422],
    [500, 503],
  ])("maps provider status %s to bounded status %s", async (providerStatus, expectedStatus) => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () =>
        Response.json(
          { message: "provider detail must not pass through" },
          { status: providerStatus }
        )
      )
    )

    const response = await POST(
      createRequest({
        action: "update-member-role",
        memberId: "member_123",
        organizationId: "org_123",
        role: "admin",
      })
    )

    expect(response.status).toBe(expectedStatus)
    expect(await response.text()).not.toContain("provider detail")
  })

  it("reports an unavailable invitation lookup without claiming the reference is stale", async () => {
    resolution.error = new Error("provider unavailable")
    vi.stubGlobal("fetch", vi.fn<typeof fetch>())

    const response = await POST(
      createRequest({
        action: "cancel-invitation",
        organizationId: "org_123",
        reference: invitationReference,
      })
    )

    expect(response.status).toBe(503)
  })
})

function createRequest(body: unknown): Request {
  return new Request("https://app.example.test/auth/organization-settings", {
    body: JSON.stringify(body),
    headers: {
      "content-type": "application/json",
      cookie: "better-auth.session_token=redacted",
      origin: "https://app.example.test",
      "x-request-id": "browser-settings-123",
    },
    method: "POST",
  })
}
