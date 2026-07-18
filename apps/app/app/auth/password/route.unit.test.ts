import { afterEach, describe, expect, it, vi } from "vitest"

import { POST } from "./route"

const { env } = vi.hoisted(() => ({
  env: {
    NEXT_PUBLIC_API_URL: "https://api.password-auth.example.test",
    NEXT_PUBLIC_APP_URL: "https://app.password-auth.example.test",
  } as const,
}))

vi.mock("../../../env", () => ({ env }))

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

    const response = await POST(
      createPasswordRequest("/auth/password", {
        email: " member@example.test ",
        mode: "sign-in",
        password: "correct horse battery staple",
      })
    )

    expect(request).toHaveBeenCalledWith(
      new URL("/api/auth/sign-in/email", env.NEXT_PUBLIC_API_URL),
      {
        body: JSON.stringify({
          email: "member@example.test",
          password: "correct horse battery staple",
        }),
        cache: "no-store",
        headers: {
          "content-type": "application/json",
          origin: new URL(env.NEXT_PUBLIC_APP_URL).origin,
        },
        method: "POST",
        redirect: "manual",
      }
    )
    expect(response.status).toBe(303)
    expect(response.headers.get("location")).toBe(new URL("/", env.NEXT_PUBLIC_APP_URL).toString())
    expect(response.headers.get("set-cookie")).toContain("better-auth.session_token=redacted")
    expect(response.headers.get("set-cookie")).not.toContain("unrelated-cookie")
    await expect(response.text()).resolves.toBe("")
  })

  it("forwards account creation and returns to the application", async () => {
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
    expect(response.headers.get("location")).toBe(new URL("/", env.NEXT_PUBLIC_APP_URL).toString())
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

    const response = await POST(passwordRequest)

    expect(response.status).toBe(403)
    expect(request).not.toHaveBeenCalled()
  })

  it("redirects rejected credentials without putting credentials in the URL", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>(async () => Response.json({ message: "server detail" }, { status: 401 }))
    )

    const response = await POST(
      createPasswordRequest("/auth/password", {
        email: "member@example.test",
        mode: "sign-in",
        password: "incorrect password",
      })
    )

    expect(response.status).toBe(303)
    expect(response.headers.get("location")).toBe(
      new URL("/sign-in?error=invalid-credentials", env.NEXT_PUBLIC_APP_URL).toString()
    )
    expect(response.headers.get("location")).not.toContain("member@example.test")
    expect(response.headers.get("location")).not.toContain("incorrect")
  })
})

function createPasswordRequest(pathname: string, input: Record<string, string>): Request {
  return new Request(new URL(pathname, env.NEXT_PUBLIC_APP_URL), {
    body: new URLSearchParams(input),
    headers: {
      origin: new URL(env.NEXT_PUBLIC_APP_URL).origin,
    },
    method: "POST",
  })
}
