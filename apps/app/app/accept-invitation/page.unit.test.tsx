import { renderToStaticMarkup } from "react-dom/server"
import { beforeEach, describe, expect, it, vi } from "vitest"

import AcceptInvitationPage from "./page"

type MockApplicationContextState =
  | { readonly context: Record<string, never>; readonly status: "authenticated" }
  | { readonly status: "unauthenticated" }

const { loadApplicationContext } = vi.hoisted(() => ({
  loadApplicationContext:
    vi.fn<
      (
        cookie: string,
        options: { readonly apiUrl: string; readonly trustedHeaders: Headers }
      ) => Promise<MockApplicationContextState>
    >(),
}))

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ cookie: "better-auth.session_token=redacted" }),
}))
vi.mock("../../env", () => ({
  deploymentRuntime: { kind: "vercel" },
  env: {
    INGRESS_RATE_LIMIT_IDENTITY_SECRET: "test-trusted-ingress-secret-at-least-32-characters",
    NEXT_PUBLIC_API_URL: "https://api.invitation.example.test",
  },
}))
vi.mock("../../lib/application-context", () => ({ loadApplicationContext }))

beforeEach(() => {
  loadApplicationContext.mockReset()
})

describe("invitation acceptance page", () => {
  it("renders the generated email link target with a Better Auth acceptance form", async () => {
    loadApplicationContext.mockResolvedValue({ context: {}, status: "authenticated" })

    const markup = renderToStaticMarkup(
      await AcceptInvitationPage({ searchParams: Promise.resolve({ id: "invite_123" }) })
    )

    expect(markup).toContain("Accept organization invitation")
    expect(markup).toContain('action="/auth/invitation"')
    expect(markup).toContain('method="post"')
    expect(markup).toContain('name="invitationId" value="invite_123"')
    expect(markup).toContain("Accept invitation")
    expect(loadApplicationContext).toHaveBeenCalledOnce()
    const applicationContextCall = loadApplicationContext.mock.calls[0]
    expect(applicationContextCall?.[0]).toBe("better-auth.session_token=redacted")
    expect(applicationContextCall?.[1]).toMatchObject({
      apiUrl: "https://api.invitation.example.test",
    })
    expect(applicationContextCall?.[1].trustedHeaders).toBeInstanceOf(Headers)
  })

  it("offers sign-in and account creation while preserving the invitation path", async () => {
    loadApplicationContext.mockResolvedValue({ status: "unauthenticated" })

    const markup = renderToStaticMarkup(
      await AcceptInvitationPage({ searchParams: Promise.resolve({ id: "invite_123" }) })
    )

    expect(markup).toContain("Continue with the invited email")
    expect(markup).toContain('href="/sign-in?returnTo=%2Faccept-invitation%3Fid%3Dinvite_123"')
    expect(markup).toContain('href="/sign-up?returnTo=%2Faccept-invitation%3Fid%3Dinvite_123"')
    expect(markup).toContain("Create account")
    expect(markup).not.toContain('action="/auth/invitation"')
  })

  it("renders rejected invitations without exposing server details", async () => {
    loadApplicationContext.mockResolvedValue({ context: {}, status: "authenticated" })

    const markup = renderToStaticMarkup(
      await AcceptInvitationPage({
        searchParams: Promise.resolve({ error: "invitation-unavailable", id: "invite_123" }),
      })
    )

    expect(markup).toContain("Invitation unavailable")
    expect(markup).toContain("expired, already used, or intended for another account")
    expect(markup).not.toContain("YOU_ARE_NOT_THE_RECIPIENT")
    expect(markup).not.toContain('action="/auth/invitation"')
  })

  it("rejects a missing invitation id before requesting session context", async () => {
    const markup = renderToStaticMarkup(
      await AcceptInvitationPage({ searchParams: Promise.resolve({}) })
    )

    expect(markup).toContain("This invitation link is invalid.")
    expect(markup).not.toContain('name="invitationId"')
    expect(loadApplicationContext).not.toHaveBeenCalled()
  })
})
