import { describe, expect, it } from "vitest"

import { isHttpUrl } from "./url.js"

describe("isHttpUrl", () => {
  it.each(["http://staging.local:4100", "https://app.example.test"])(
    "accepts the application origin %s",
    (value) => {
      expect(isHttpUrl(value)).toBe(true)
    }
  )

  it.each(["ftp://staging.local", "javascript:alert(1)", "not-a-url"])(
    "rejects the non-HTTP URL %s",
    (value) => {
      expect(isHttpUrl(value)).toBe(false)
    }
  )
})
