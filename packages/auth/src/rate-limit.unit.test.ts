import { describe, expect, it } from "vitest"

import { betterAuthRateLimitOptions } from "./rate-limit.js"

describe("Better Auth rate limiting", () => {
  it("uses persistent storage with an explicit production-safe baseline", () => {
    expect(betterAuthRateLimitOptions).toEqual({
      enabled: true,
      max: 100,
      storage: "database",
      window: 60,
    })
  })
})
