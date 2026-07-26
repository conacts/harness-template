import { afterEach, describe, expect, it, vi } from "vitest"
import {
  trustedIngressClientIpHeader,
  trustedIngressSignatureHeader,
} from "@repo/auth/trusted-ingress"

import { POST } from "./route"

const { env } = vi.hoisted(() => ({
  env: {
    HARNESS_APP_URL: "https://app.password-auth.example.test",
    INGRESS_RATE_LIMIT_IDENTITY_SECRET: "test-trusted-ingress-secret-at-least-32-characters",
    NEXT_PUBLIC_API_URL: "https://api.password-auth.example.test",
    NEXT_PUBLIC_APP_URL: "https://app.password-auth.example.test",
  } as const,
}))

vi.mock("../../../env", () => ({ deploymentRuntime: { kind: "vercel" }, env }))

afterEach(() => {
  vi.unstubAllGlobals()
})

describe("password authentication browser adapter", () => {
  it("forwards a same-origin sign-in and returns only the Better Auth session cookie", async () => {
    const authHeaders = new Headers()
    authHeaders.append("set-cookie", "better-auth.session_token=redacted; Path=/; HttpOnly; Secure")
    authHeaders.append("set-cookie", "unrelated-cookie=must-not-be-forwarded; Path=/")
    const request = vi.fn<typeof fetch>(async () =>
      Response.json({ token: "must-not-be-forwarded" }, { headers: authHeaders })
    )
    vi.stubGlobal("fetch", request)

    const passwordRequest = createPasswordRequest("/auth/password", {
      email: " member@example.test ",
      mode: "sign-in",
      password: "correct horse battery staple",
    })
    passwordRequest.headers.set("authorization", "Bearer must-not-be-forwarded")
    passwordRequest.headers.set("cookie", "better-auth.session_token=must-not-be-forwarded")
    passwordRequest.headers.set("user-agent", "Harness Browser/1.0")
    passwordRequest.headers.set("x-api-key", "must-not-be-forwarded")
    passwordRequest.headers.set("x-request-id", "browser-password-123")
    passwordRequest.headers.set("x-forwarded-for", "198.51.100.10")
    passwordRequest.headers.set("x-unrelated", "must-not-be-forwarded")
    passwordRequest.headers.set("x-vercel-forwarded-for", "203.0.113.42")

    const response = await POST(passwordRequest)

    expect(request).toHaveBeenCalledWith(
      new URL("/api/auth/sign-in/email", env.NEXT_PUBLIC_API_URL),
      expect.objectContaining({
        body: JSON.stringify({
          email: "member@example.test",
          password: "correct horse battery staple",
        }),
        cache: "no-store",
        method: "POST",
        redirect: "manual",
      })
    )
    const forwardedHeaders = new Headers(request.mock.calls[0]?.[1]?.headers)
    expect(forwardedHeaders.get("content-type")).toBe("application/json")
    expect(forwardedHeaders.get("origin")).toBe(new URL(env.NEXT_PUBLIC_APP_URL).origin)
    expect(forwardedHeaders.get("user-agent")).toBe("Harness Browser/1.0")
    expect(forwardedHeaders.get("x-request-id")).toBe("browser-password-123")
    expect(forwardedHeaders.get(trustedIngressClientIpHeader)).toBe("203.0.113.42")
    expect(forwardedHeaders.get(trustedIngressSignatureHeader)).toBeTruthy()
    expect(forwardedHeaders.has("x-vercel-forwarded-for")).toBe(false)
    expect(response.status).toBe(303)
    expect(response.headers.get("location")).toBe(new URL("/", env.NEXT_PUBLIC_APP_URL).toString())
    expect(response.headers.get("set-cookie")).toContain("better-auth.session_token=redacted")
    expect(response.headers.get("set-cookie")).not.toContain("unrelated-cookie")
    await expect(response.text()).resolves.toBe("")
  })

  it("does not trust a caller-supplied forwarding chain", async () => {
    const request = vi.fn<typeof fetch>(async () => Response.json({ ok: true }))
    vi.stubGlobal("fetch", request)
    const passwordRequest = createPasswordRequest("/auth/password", {
      email: " member@example.test ",
      mode: "sign-in",
      password: "correct horse battery staple",
    })
    passwordRequest.headers.set("user-agent", "Harness Browser/1.0")
    passwordRequest.headers.set("x-forwarded-for", "198.51.100.10")
    passwordRequest.headers.set("x-vercel-forwarded-for", "203.0.113.42, 198.51.100.10")

    await POST(passwordRequest)

    const forwardedHeaders = new Headers(request.mock.calls[0]?.[1]?.headers)

    expect(forwardedHeaders.get("user-agent")).toBe("Harness Browser/1.0")
    expect(forwardedHeaders.has("x-forwarded-for")).toBe(false)
    expect(forwardedHeaders.has("x-vercel-forwarded-for")).toBe(false)
  })

  it("forwards invited account creation and returns to the invitation", async () => {
    const request = vi.fn<typeof fetch>(async () =>
      Response.json(
        { token: "must-not-be-forwarded" },
        {
          headers: {
            "set-cookie": "better-auth.session_token=redacted; Path=/; HttpOnly; Secure",
          },
        }
      )
    )
    vi.stubGlobal("fetch", request)

    const response = await POST(
      createPasswordRequest("/auth/password", {
        email: "new-member@example.test",
        mode: "sign-up",
        name: " Harness Member ",
        password: "correct horse battery staple",
        returnTo: "/accept-invitation?id=invite_123",
      })
    )

    expect(request).toHaveBeenCalledWith(
      new URL("/api/auth/sign-up/email", env.NEXT_PUBLIC_API_URL),
      expect.objectContaining({
        body: JSON.stringify({
          email: "new-member@example.test",
          name: "Harness Member",
          password: "correct horse battery staple",
        }),
      })
    )
    expect(response.status).toBe(303)
    expect(response.headers.get("location")).toBe(
      new URL("/accept-invitation?id=invite_123", env.NEXT_PUBLIC_APP_URL).toString()
    )
  })

  it("accepts the actual same-origin preview alias when it differs from the deployment URL", async () => {
    const request = vi.fn<typeof fetch>(async () => Response.json({ ok: true }))
    vi.stubGlobal("fetch", request)
    const previewAlias = "https://app-git-feature.password-auth.example.test"

    const response = await POST(
      createPasswordRequest(
        "/auth/password",
        {
          email: "member@example.test",
          mode: "sign-in",
          password: "correct horse battery staple",
        },
        previewAlias
      )
    )

    const forwardedHeaders = new Headers(request.mock.calls[0]?.[1]?.headers)

    expect(forwardedHeaders.get("origin")).toBe(previewAlias)
    expect(response.status).toBe(303)
    expect(response.headers.get("location")).toBe(`${previewAlias}/`)
  })

  it("accepts the configured canonical origin when a trusted local proxy changes request.url", async () => {
    const request = vi.fn<typeof fetch>(async () => Response.json({ ok: true }))
    vi.stubGlobal("fetch", request)
    const passwordRequest = createPasswordRequest(
      "/auth/password",
      {
        email: "member@example.test",
        mode: "sign-in",
        password: "correct horse battery staple",
      },
      "http://localhost:3216"
    )
    passwordRequest.headers.set("origin", env.NEXT_PUBLIC_APP_URL)

    const response = await POST(passwordRequest)
    const forwardedHeaders = new Headers(request.mock.calls[0]?.[1]?.headers)

    expect(forwardedHeaders.get("origin")).toBe(env.NEXT_PUBLIC_APP_URL)
    expect(response.status).toBe(303)
    expect(response.headers.get("location")).toBe(`${env.NEXT_PUBLIC_APP_URL}/`)
  })

  it.each([
    ["/accept-invitation?id=invite_123", "/accept-invitation?id=invite_123"],
    ["https://attacker.example/steal", "/"],
    ["http://[", "/"],
  ])("redirects a successful sign-in with returnTo %s to %s", async (returnTo, pathname) => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => Response.json({ ok: true }))
    )

    const response = await POST(
      createPasswordRequest("/auth/password", {
        email: "member@example.test",
        mode: "sign-in",
        password: "correct horse battery staple",
        returnTo,
      })
    )

    expect(response.status).toBe(303)
    expect(response.headers.get("location")).toBe(
      new URL(pathname, env.NEXT_PUBLIC_APP_URL).toString()
    )
  })

  it("rejects cross-origin credential submission without calling Better Auth", async () => {
    const request = vi.fn<typeof fetch>()
    vi.stubGlobal("fetch", request)
    const passwordRequest = createPasswordRequest("/auth/password", {
      email: "member@example.test",
      mode: "sign-in",
      password: "correct horse battery staple",
    })
    passwordRequest.headers.set("origin", "https://attacker.example")
    passwordRequest.headers.set("x-forwarded-host", "attacker.example")
    passwordRequest.headers.set("x-forwarded-proto", "https")

    const response = await POST(passwordRequest)

    expect(response.status).toBe(403)
    expect(request).not.toHaveBeenCalled()
  })

  it("preserves the invitation after rejected credentials without putting credentials in the URL", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => Response.json({ message: "server detail" }, { status: 401 }))
    )

    const response = await POST(
      createPasswordRequest("/auth/password", {
        email: "member@example.test",
        mode: "sign-in",
        password: "incorrect password",
        returnTo: "/accept-invitation?id=invite_123",
      })
    )

    expect(response.status).toBe(303)
    expect(response.headers.get("location")).toBe(
      new URL(
        "/sign-in?error=invalid-credentials&returnTo=%2Faccept-invitation%3Fid%3Dinvite_123",
        env.NEXT_PUBLIC_APP_URL
      ).toString()
    )
    expect(response.headers.get("location")).not.toContain("member@example.test")
    expect(response.headers.get("location")).not.toContain("incorrect")
  })

  it("preserves the invitation after a rejected account-creation attempt", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => Response.json({ message: "server detail" }, { status: 422 }))
    )

    const response = await POST(
      createPasswordRequest("/auth/password", {
        email: "new-member@example.test",
        mode: "sign-up",
        name: "Harness Member",
        password: "correct horse battery staple",
        returnTo: "/accept-invitation?id=invite_123",
      })
    )

    expect(response.status).toBe(303)
    expect(response.headers.get("location")).toBe(
      new URL(
        "/sign-up?error=account-unavailable&returnTo=%2Faccept-invitation%3Fid%3Dinvite_123",
        env.NEXT_PUBLIC_APP_URL
      ).toString()
    )
  })
})

function createPasswordRequest(
  pathname: string,
  input: Record<string, string>,
  requestOrigin: string = env.NEXT_PUBLIC_APP_URL
): Request {
  return new Request(new URL(pathname, requestOrigin), {
    body: new URLSearchParams(input),
    headers: {
      origin: new URL(requestOrigin).origin,
    },
    method: "POST",
  })
}
