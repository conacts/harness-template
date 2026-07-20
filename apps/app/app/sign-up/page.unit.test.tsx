import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import SignUpPage from "./page"

describe("sign-up page", () => {
  it("preserves a valid invitation return path for a new account", async () => {
    const markup = renderToStaticMarkup(
      await SignUpPage({
        searchParams: Promise.resolve({
          returnTo: "/accept-invitation?id=invite_123",
        }),
      })
    )

    expect(markup).toContain('name="mode" value="sign-up"')
    expect(markup).toContain('name="returnTo" value="/accept-invitation?id=invite_123"')
    expect(markup).toContain('href="/sign-in?returnTo=%2Faccept-invitation%3Fid%3Dinvite_123"')
  })

  it("drops a malformed external return target", async () => {
    const markup = renderToStaticMarkup(
      await SignUpPage({
        searchParams: Promise.resolve({ returnTo: "http://[" }),
      })
    )

    expect(markup).not.toContain('name="returnTo"')
    expect(markup).toContain('href="/sign-in"')
  })
})
