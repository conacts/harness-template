import { describe, expect, it, vi } from "vitest"

import { getRequestCorrelationId } from "./request-correlation"

describe("getRequestCorrelationId", () => {
  it("preserves a valid browser request identifier", () => {
    expect(getRequestCorrelationId(new Headers({ "x-request-id": "browser-123" }))).toBe(
      "browser-123"
    )
  })

  it("replaces unsafe incoming request identifiers", () => {
    vi.spyOn(crypto, "randomUUID").mockReturnValue("generated-123")

    expect(getRequestCorrelationId(new Headers({ "x-request-id": "invalid value" }))).toBe(
      "browser-generated-123"
    )
  })
})
