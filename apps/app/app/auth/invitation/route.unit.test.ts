import { afterEach, describe, expect, it, vi } from "vitest"

import { POST } from "./route"

const { env } = vi.hoisted(() => ({
  env: {
    HARNESS_APP_URL: "https://app.invitation.example.test",
    INGRESS_RATE_LIMIT_IDENTITY_SECRET: "test-trusted-ingress-secret-at-least-32-characters",
    NEXT_PUBLIC_API_URL: "https://api.invitation.example.test",
    NEXT_PUBLIC_APP_URL: "https://app.invitation.example.test",
  } as const,
}))

vi.mock("../../../env", () => ({ deploymentRuntime: { kind: "vercel" }, env }))

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("organization invitation browser adapter", () => {
  it("accepts through Better Auth and returns only its session cookie", async () => {
    const authHeaders = new Headers()
    authHeaders.append("set-cookie", "better-auth.session_token=updated; Path=/; HttpOnly; Secure")
    authHeaders.append("set-cookie", "unrelated-cookie=must-not-be-forwarded; Path=/")
    const request = vi.fn<typeof fetch>(async () =>
      Response.json({ member: { id: "member_123" } }, { headers: authHeaders })
    )
    vi.stubGlobal("fetch", request)
    const invitationRequest = createInvitationRequest({ invitationId: "invite_123" })
    invitationRequest.headers.set("authorization", "Bearer must-not-be-forwarded")
    invitationRequest.headers.set("cookie", "better-auth.session_token=redacted; theme=dark")
    invitationRequest.headers.set("x-api-key", "must-not-be-forwarded")
    invitationRequest.headers.set("x-request-id", "browser-invitation-123")

    const response = await POST(invitationRequest)

    expect(request).toHaveBeenCalledWith(
      new URL("/api/auth/organization/accept-invitation", env.NEXT_PUBLIC_API_URL),
      {
        body: JSON.stringify({ invitationId: "invite_123" }),
        cache: "no-store",
        headers: new Headers({
          "content-type": "application/json",
          cookie: "better-auth.session_token=redacted; theme=dark",
          origin: env.NEXT_PUBLIC_APP_URL,
          "x-request-id": "browser-invitation-123",
        }),
        method: "POST",
        redirect: "manual",
      }
    )
    expect(response.status).toBe(303)
    expect(response.headers.get("location")).toBe(new URL("/", env.NEXT_PUBLIC_APP_URL).toString())
    expect(response.headers.get("set-cookie")).toContain("better-auth.session_token=updated")
    expect(response.headers.get("set-cookie")).not.toContain("unrelated-cookie")
    await expect(response.text()).resolves.toBe("")
  })

  it.each([
    [401, "sign-in-required"],
    [400, "invitation-unavailable"],
    [403, "invitation-unavailable"],
    [500, "unavailable"],
  ] as const)("maps Better Auth HTTP %s to the %s page state", async (status, error) => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () =>
        Response.json({ message: "sensitive server detail" }, { status })
      )
    )

    const response = await POST(createInvitationRequest({ invitationId: "invite_123" }))
    const location = new URL(response.headers.get("location") ?? "")

    expect(response.status).toBe(303)
    expect(location.pathname).toBe("/accept-invitation")
    expect(location.searchParams.get("id")).toBe("invite_123")
    expect(location.searchParams.get("error")).toBe(error)
    expect(location.toString()).not.toContain("sensitive")
  })

  it("rejects cross-origin submissions without calling Better Auth", async () => {
    const request = vi.fn<typeof fetch>()
    vi.stubGlobal("fetch", request)
    const invitationRequest = createInvitationRequest({ invitationId: "invite_123" })
    invitationRequest.headers.set("origin", "https://attacker.example")

    const response = await POST(invitationRequest)

    expect(response.status).toBe(403)
    expect(request).not.toHaveBeenCalled()
  })

  it("accepts the configured canonical origin when a trusted local proxy changes request.url", async () => {
    const request = vi.fn<typeof fetch>(async () => Response.json({ member: { id: "member_123" } }))
    vi.stubGlobal("fetch", request)
    const proxiedRequest = new Request("http://localhost:3216/auth/invitation", {
      body: new URLSearchParams({ invitationId: "invite_123" }),
      headers: {
        origin: env.NEXT_PUBLIC_APP_URL,
      },
      method: "POST",
    })

    const response = await POST(proxiedRequest)
    const forwardedHeaders = new Headers(request.mock.calls[0]?.[1]?.headers)

    expect(forwardedHeaders.get("origin")).toBe(env.NEXT_PUBLIC_APP_URL)
    expect(response.status).toBe(303)
    expect(response.headers.get("location")).toBe(new URL("/", env.NEXT_PUBLIC_APP_URL).toString())
  })

  it("rejects a missing invitation id before calling Better Auth", async () => {
    const request = vi.fn<typeof fetch>()
    vi.stubGlobal("fetch", request)

    const response = await POST(createInvitationRequest({ invitationId: "" }))
    const location = new URL(response.headers.get("location") ?? "")

    expect(response.status).toBe(303)
    expect(location.pathname).toBe("/accept-invitation")
    expect(location.searchParams.get("error")).toBe("invalid-invitation")
    expect(location.searchParams.has("id")).toBe(false)
    expect(request).not.toHaveBeenCalled()
  })
})

function createInvitationRequest(input: Record<string, string>): Request {
  return new Request(new URL("/auth/invitation", env.NEXT_PUBLIC_APP_URL), {
    body: new URLSearchParams(input),
    headers: {
      origin: env.NEXT_PUBLIC_APP_URL,
    },
    method: "POST",
  })
}
