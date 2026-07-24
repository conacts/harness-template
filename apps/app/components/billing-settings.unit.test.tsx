import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { BillingSettings } from "./billing-settings"
import type { BillingSettingsState } from "../lib/billing-settings"

describe("BillingSettings", () => {
  it.each([
    [{ status: "unconfigured" }, "Unconfigured"],
    [{ status: "no-subscription" }, "No subscription"],
    [{ cancelAtPeriodEnd: false, currentPeriodEnd: null, status: "active" }, "Active"],
    [{ status: "incomplete" }, "Incomplete"],
    [{ status: "past-due" }, "Past due"],
    [{ status: "canceled" }, "Canceled"],
    [{ status: "unauthorized" }, "Access unavailable"],
    [{ status: "failure" }, "Unavailable"],
  ] as const)("renders the %s billing state safely", (state, label) => {
    const markup = renderToStaticMarkup(
      createElement(BillingSettings, { state: state as BillingSettingsState })
    )

    expect(markup).toContain(label)
    expect(markup).not.toContain("price_")
    expect(markup).not.toContain("Customer portal")
  })
})
