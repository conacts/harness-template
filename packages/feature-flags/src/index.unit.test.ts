import { describe, expect, it, vi } from "vitest"

import type { PostHogFlagClient } from "./adapters/posthog.js"

vi.mock("server-only", () => ({}))

describe("repository feature flags", () => {
  it("preserves the zero-argument providerless call surface when PostHog is absent", async () => {
    vi.resetModules()
    vi.doMock("@repo/analytics/server", () => ({ analytics: undefined }))

    const { showBetaFeature } = await import("./index.js")

    expect(showBetaFeature).toEqual(expect.any(Function))
    expect(showBetaFeature.key).toBe("show-beta-feature")
    expect(showBetaFeature.adapter).toBeUndefined()
  })

  it("composes the PostHog adapter without changing the call surface", async () => {
    vi.resetModules()
    vi.doMock("@repo/analytics/server", () => ({
      analytics: {
        evaluateFlags: vi.fn<PostHogFlagClient["evaluateFlags"]>(),
      },
    }))

    const { showBetaFeature } = await import("./index.js")

    expect(showBetaFeature).toEqual(expect.any(Function))
    expect(showBetaFeature.adapter?.adapterId).toBe("posthog-feature-flags")
  })
})
