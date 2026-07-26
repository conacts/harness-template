import { describe, expect, it } from "vitest"

import { trustedClientIpHeader } from "./trusted-ingress.js"
import { betterAuthIpAddressOptions, betterAuthRateLimitOptions } from "./rate-limit.js"

describe("Better Auth rate limiting", () => {
  it("uses the process-edge normalized client IP header", () => {
    expect(betterAuthIpAddressOptions).toEqual({
      ipAddressHeaders: [trustedClientIpHeader],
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
