import { describe, expect, it } from "vitest"

import { createPostHogProxyRewrites } from "./next-config.js"

describe("createPostHogProxyRewrites", () => {
  it("uses US cloud ingest and asset hosts by default", () => {
    expect(createPostHogProxyRewrites()).toEqual([
      {
        destination: "https://us-assets.i.posthog.com/static/:path*",
        source: "/ingest/static/:path*",
      },
      {
        destination: "https://us-assets.i.posthog.com/array/:path*",
        source: "/ingest/array/:path*",
      },
      {
        destination: "https://us.i.posthog.com/:path*",
        source: "/ingest/:path*",
      },
    ])
  })

  it("uses the configured PostHog region for browser proxy rewrites", () => {
    expect(
      createPostHogProxyRewrites({
        path: "/ph",
        postHogHost: "https://eu.posthog.com",
      })
    ).toEqual([
      {
        destination: "https://eu-assets.i.posthog.com/static/:path*",
        source: "/ph/static/:path*",
      },
      {
        destination: "https://eu-assets.i.posthog.com/array/:path*",
        source: "/ph/array/:path*",
      },
      {
        destination: "https://eu.i.posthog.com/:path*",
        source: "/ph/:path*",
      },
    ])
  })
})
