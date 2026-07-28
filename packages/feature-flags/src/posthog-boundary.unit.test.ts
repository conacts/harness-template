import { describe, expect, it, vi } from "vitest"

vi.mock("server-only", () => ({}))

describe("PostHog feature flag source boundary", () => {
  it("validates malformed provider configuration only when the adapter is selected", async () => {
    vi.resetModules()
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN", "invalid-provider-token")

    await expect(import("./adapters/posthog.js")).rejects.toThrow(
      [
        "Invalid analytics environment.",
        "- NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: Expected a PostHog project token starting with phc_.",
      ].join("\n")
    )
  })
})
