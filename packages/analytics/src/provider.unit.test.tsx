import { isValidElement, type ReactElement, type ReactNode } from "react"
import { describe, expect, it } from "vitest"

import { Analytics as VercelAnalytics } from "@vercel/analytics/react"

import { AnalyticsProvider } from "./provider.js"

function readProviderChildren(runtime: "local" | "self-hosted" | "vercel") {
  const provider = AnalyticsProvider({
    children: "application",
    runtime,
  }) as ReactElement<{ readonly children: ReactNode[] }>

  return provider.props.children
}

describe("AnalyticsProvider", () => {
  it.each(["local", "self-hosted"] as const)(
    "omits Vercel Web Analytics for the %s runtime",
    (runtime) => {
      const children = readProviderChildren(runtime)

      expect(children[0]).toBe("application")
      expect(children[1]).toBeNull()
    }
  )

  it("preserves the Vercel Analytics component for the Vercel runtime", () => {
    const children = readProviderChildren("vercel")
    const analytics = children[1]

    if (!isValidElement(analytics)) {
      throw new Error("Expected the Vercel Analytics component")
    }

    expect(analytics.type).toBe(VercelAnalytics)
  })
})
