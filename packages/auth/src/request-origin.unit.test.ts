import { describe, expect, it } from "vitest"

import { isRequestOriginTrusted } from "./request-origin.js"

const trustedOrigins = ["https://app.example.test/", "https://alternate.example.test"] as const

function requestWithOrigin(origin?: string) {
  return new Request("https://api.example.test/api/api-keys", {
    headers: origin !== undefined && origin.length > 0 ? { origin } : undefined,
  })
}

describe("isRequestOriginTrusted", () => {
  it.each(["https://app.example.test", "https://alternate.example.test"])(
    "accepts the exact trusted origin %s",
    (origin) => {
      expect(isRequestOriginTrusted(requestWithOrigin(origin), trustedOrigins)).toBe(true)
    }
  )

  it.each([
    undefined,
    "null",
    "https://attacker.example.test",
    "https://app.example.test/path",
    "https://app.example.test?query=true",
    "https://user@app.example.test",
  ])("rejects an absent or non-exact origin: %s", (origin) => {
    expect(isRequestOriginTrusted(requestWithOrigin(origin), trustedOrigins)).toBe(false)
  })
})
