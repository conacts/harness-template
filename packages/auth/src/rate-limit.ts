import type { BetterAuthOptions } from "better-auth"

export const betterAuthIpAddressOptions = {
  ipAddressHeaders: ["x-vercel-forwarded-for"],
} as const satisfies NonNullable<NonNullable<BetterAuthOptions["advanced"]>["ipAddress"]>

export const betterAuthRateLimitOptions = {
  enabled: true,
  max: 100,
  storage: "database",
  window: 60,
} as const satisfies NonNullable<BetterAuthOptions["rateLimit"]>
