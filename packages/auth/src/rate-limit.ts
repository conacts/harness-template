import type { BetterAuthOptions } from "better-auth"

export const betterAuthRateLimitOptions = {
  enabled: true,
  max: 100,
  storage: "database",
  window: 60,
} as const satisfies NonNullable<BetterAuthOptions["rateLimit"]>
