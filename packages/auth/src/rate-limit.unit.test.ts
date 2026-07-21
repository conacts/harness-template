import { describe, expect, it } from "vitest"

import { betterAuthIpAddressOptions, betterAuthRateLimitOptions } from "./rate-limit.js"

describe("Better Auth rate limiting", () => {
  it("uses Vercel's overwrite-protected client IP header", () => {
    expect(betterAuthIpAddressOptions).toEqual({
      ipAddressHeaders: ["x-vercel-forwarded-for"],
    })
  })

  it("uses persistent storage with an explicit production-safe baseline", () => {
    expect(betterAuthRateLimitOptions).toEqual({
      enabled: true,
      max: 100,
      storage: "database",
      window: 60,
    })
  })
})
