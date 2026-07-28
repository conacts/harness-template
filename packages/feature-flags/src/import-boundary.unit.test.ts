import { RequestCookies } from "@edge-runtime/cookies"
import { HeadersAdapter, RequestCookiesAdapter } from "flags"
import { describe, expect, it, vi } from "vitest"

describe("feature flag source import boundaries", () => {
  it("keeps the providerless factory free of analytics and PostHog modules", async () => {
    vi.resetModules()
    vi.doMock("server-only", () => ({}))
    vi.doMock("@repo/analytics/server", () => {
      throw new Error("Providerless feature flags must not load @repo/analytics/server.")
    })
    vi.doMock("posthog-node", () => {
      throw new Error("Providerless feature flags must not load posthog-node.")
    })
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN", "invalid-provider-token")

    const { createFlag } = await import("./lib/create-flag.js")
    const providerlessFlag = createFlag("providerless", { defaultValue: true })

    if (providerlessFlag.decide === undefined) {
      throw new Error("Expected the providerless flag to expose its decision function.")
    }

    const headers = HeadersAdapter.seal(new Headers())
    const cookies = RequestCookiesAdapter.seal(new RequestCookies(new Headers()))

    expect(
      await Promise.resolve(
        providerlessFlag.decide({
          cookies,
          headers,
        })
      )
    ).toBe(true)
  })
})
