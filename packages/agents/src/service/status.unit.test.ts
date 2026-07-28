import { describe, expect, it } from "vitest"

import { normalizeLimit } from "./status.js"

describe("normalizeLimit", () => {
  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    "uses the default limit for the non-finite value %s",
    (value) => {
      expect(normalizeLimit(value, 20, 100)).toBe(20)
    }
  )

  it.each([undefined, 0, -1])("uses the default limit for %s", (value) => {
    expect(normalizeLimit(value, 20, 100)).toBe(20)
  })

  it("caps finite limits at the maximum", () => {
    expect(normalizeLimit(101, 20, 100)).toBe(100)
  })
})
