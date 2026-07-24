import { describe, expect, it } from "vitest"

import { loadBillingSettings } from "./billing-settings"

const apiUrl = "https://api.example.test"
const organizationId = "org_123"

describe("loadBillingSettings", () => {
  it.each([
    [null, "no-subscription"],
    ["active", "active"],
    ["incomplete", "incomplete"],
    ["past_due", "past-due"],
    ["canceled", "canceled"],
  ] as const)("maps %s safely to %s", async (subscriptionStatus, expectedStatus) => {
    const state = await loadBillingSettings("session=redacted", organizationId, {
      apiUrl,
      fetch: async () => Response.json(billingResponse(subscriptionStatus)),
    })

    expect(state.status).toBe(expectedStatus)
  })

  it("maps absent, unauthorized, and invalid responses to honest states", async () => {
    const unavailable = await loadBillingSettings("session=redacted", organizationId, {
      apiUrl,
      fetch: async () => new Response(null, { status: 404 }),
    })
    const unauthorized = await loadBillingSettings("session=redacted", organizationId, {
      apiUrl,
      fetch: async () => new Response(null, { status: 403 }),
    })
    const invalid = await loadBillingSettings("session=redacted", organizationId, {
      apiUrl,
      fetch: async () => Response.json({ subscription: { status: "active" } }),
    })

    expect(unavailable).toEqual({ status: "unconfigured" })
    expect(unauthorized).toEqual({ status: "unauthorized" })
    expect(invalid).toEqual({ status: "failure" })
  })

  it("does not accept another organization's response", async () => {
    const state = await loadBillingSettings("session=redacted", organizationId, {
      apiUrl,
      fetch: async () => Response.json(billingResponse("active", "org_other")),
    })

    expect(state).toEqual({ status: "failure" })
  })
})

function billingResponse(
  subscriptionStatus: "active" | "canceled" | "incomplete" | "past_due" | null,
  responseOrganizationId = organizationId
) {
  return {
    access: {
      active: subscriptionStatus === "active",
      reason: subscriptionStatus === null ? "no_subscription" : "inactive_subscription",
    },
    customer: null,
    subscription: subscriptionStatus
      ? {
          cancelAtPeriodEnd: false,
          currentPeriodEnd: "2026-08-01T00:00:00.000Z",
          organizationId: responseOrganizationId,
          status: subscriptionStatus,
        }
      : null,
  }
}
