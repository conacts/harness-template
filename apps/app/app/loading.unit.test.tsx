import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import Loading from "./loading"

describe("dashboard loading state", () => {
  it("announces loading without exposing placeholder application data", () => {
    const markup = renderToStaticMarkup(<Loading />)

    expect(markup).toContain("Loading organization dashboard")
    expect(markup).toContain('data-slot="skeleton"')
    expect(markup).not.toContain(">24<")
    expect(markup).not.toContain("Open run")
  })
})
