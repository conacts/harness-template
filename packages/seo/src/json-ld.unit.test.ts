import { describe, expect, it } from "vitest"

import { serializeJsonLd } from "./json-ld.js"

describe("serializeJsonLd", () => {
  it("escapes HTML-significant characters", () => {
    expect(
      serializeJsonLd({
        "@context": "https://schema.org",
        "@type": "WebSite",
        name: "<Harness & Template>",
      })
    ).toContain("\\u003cHarness \\u0026 Template\\u003e")
  })
})
