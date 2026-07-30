import { afterEach, describe, expect, it, vi } from "vitest"

import { createAnalyticsEnv } from "./env.js"

describe("createAnalyticsEnv", () => {
  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("rejects an invalid configured PostHog token", () => {
    vi.stubEnv("NEXT_PUBLIC_GA_MEASUREMENT_ID", undefined)
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_HOST", "https://us.posthog.com")
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN", "invalid")
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_PROXY_PATH", "/ingest")

    expect(() => createAnalyticsEnv()).toThrow(
      [
        "Invalid analytics environment.",
        "- NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN: Expected a PostHog project token starting with phc_.",
      ].join("\n")
    )
  })
})
