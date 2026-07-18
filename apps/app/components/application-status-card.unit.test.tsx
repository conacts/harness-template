import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { ApplicationStatusCard } from "./application-status-card"

describe("application shell protected states", () => {
  it.each([
    ["unauthenticated", "Sign in required"],
    ["unauthorized", "Organization access unavailable"],
    ["failure", "Application context unavailable"],
    ["empty", "No organizations yet"],
  ] as const)("renders the %s state without protected dashboard content", (status, title) => {
    const markup = renderToStaticMarkup(createElement(ApplicationStatusCard, { status }))

    expect(markup).toContain(title)
    expect(markup).not.toContain("Operations")
    expect(markup).not.toContain("Workspace lifecycle audit")
  })

  it("routes signed-out accounts to the email and password entry flow", () => {
    const markup = renderToStaticMarkup(
      createElement(ApplicationStatusCard, { status: "unauthenticated" })
    )

    expect(markup).toContain('href="/sign-in"')
    expect(markup).toContain("Sign in with email and password")
  })
})
