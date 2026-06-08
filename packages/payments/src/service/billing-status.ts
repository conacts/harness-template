import type { BillingStatus } from "./types.js"

export function createBillingAccessStatus(
  subscription: BillingStatus["subscription"]
): BillingStatus["access"] {
  if (!subscription) {
    return {
      active: false,
      reason: "no_subscription",
    }
  }

  if (subscription.status === "active" || subscription.status === "trialing") {
    return {
      active: true,
      reason: "active_subscription",
    }
  }

  return {
    active: false,
    reason: "inactive_subscription",
  }
}
