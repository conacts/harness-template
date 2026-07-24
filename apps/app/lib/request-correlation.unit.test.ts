import { describe, expect, it, vi } from "vitest"

import { getRequestCorrelationId } from "./request-correlation"

describe("getRequestCorrelationId", () => {
  it("preserves a valid browser request identifier", () => {
    expect(getRequestCorrelationId(new Headers({ "x-request-id": "browser-123" }))).toBe(
      "browser-123"
    )
  })

  it.each(["invalid value", "browser.review", "x".repeat(129)])(
    "replaces an API-incompatible incoming request identifier: %s",
    (requestId) => {
      vi.spyOn(crypto, "randomUUID").mockReturnValue("generated-123")

      expect(getRequestCorrelationId(new Headers({ "x-request-id": requestId }))).toBe(
        "browser-generated-123"
      )
    }
  )
})
