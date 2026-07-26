import type { BetterAuthOptions } from "better-auth"

import { trustedClientIpHeader } from "./trusted-ingress.js"

export const betterAuthIpAddressOptions = {
  ipAddressHeaders: [trustedClientIpHeader],
} as const satisfies NonNullable<NonNullable<BetterAuthOptions["advanced"]>["ipAddress"]>

export const betterAuthRateLimitOptions = {
  enabled: true,
  max: 100,
  storage: "database",
  window: 60,
} as const satisfies NonNullable<BetterAuthOptions["rateLimit"]>
