import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { PasswordAuthForm } from "./password-auth-form"

describe("password authentication form", () => {
  it("renders an accessible sign-in form and account-creation path", () => {
    const markup = renderToStaticMarkup(<PasswordAuthForm mode="sign-in" />)

    expect(markup).toContain("Sign in")
    expect(markup).toContain('action="/auth/password"')
    expect(markup).toContain('method="post"')
    expect(markup).toContain('name="mode" value="sign-in"')
    expect(markup).toContain('type="email"')
    expect(markup).toContain('autoComplete="current-password"')
    expect(markup).toContain('href="/sign-up"')
    expect(markup).not.toContain('name="name"')
  })

  it("renders account creation with the Better Auth password limits", () => {
    const markup = renderToStaticMarkup(<PasswordAuthForm mode="sign-up" />)

    expect(markup).toContain("Create account")
    expect(markup).toContain('action="/auth/password"')
    expect(markup).toContain('method="post"')
    expect(markup).toContain('name="mode" value="sign-up"')
    expect(markup).toContain('name="name"')
    expect(markup).toContain('autoComplete="new-password"')
    expect(markup).toContain('minLength="8"')
    expect(markup).toContain('maxLength="128"')
    expect(markup).toContain('href="/sign-in"')
  })

  it("renders only a generic server-owned error", () => {
    const markup = renderToStaticMarkup(
      <PasswordAuthForm mode="sign-in" errorMessage="Email or password is incorrect." />
    )

    expect(markup).toContain("Email or password is incorrect.")
    expect(markup).toContain('role="alert"')
  })

  it.each([
    ["sign-in", "/sign-up"],
    ["sign-up", "/sign-in"],
  ] as const)(
    "preserves a validated post-authentication path across the %s form and alternate path",
    (mode, alternatePath) => {
      const markup = renderToStaticMarkup(
        <PasswordAuthForm mode={mode} returnTo="/accept-invitation?id=invite_123" />
      )

      expect(markup).toContain('name="returnTo" value="/accept-invitation?id=invite_123"')
      expect(markup).toContain(
        `href="${alternatePath}?returnTo=%2Faccept-invitation%3Fid%3Dinvite_123"`
      )
      expect(markup).not.toContain("password=")
      expect(markup).not.toContain("email=")
    }
  )
})
