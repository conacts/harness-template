import { describe, expect, it } from "vitest"

import { createPostHogProxyRewrites, getPostHogRegionForHost } from "./next-config.js"

describe("createPostHogProxyRewrites", () => {
  it("creates US PostHog rewrites by default", () => {
    expect(createPostHogProxyRewrites()).toEqual([
      {
        source: "/ingest/static/:path*",
        destination: "https://us-assets.i.posthog.com/static/:path*",
      },
      {
        source: "/ingest/array/:path*",
        destination: "https://us-assets.i.posthog.com/array/:path*",
      },
      {
        source: "/ingest/:path*",
        destination: "https://us.i.posthog.com/:path*",
      },
    ])
  })

  it("can target the EU region and a custom proxy path", () => {
    expect(createPostHogProxyRewrites({ path: "/events", region: "eu" })).toEqual([
      {
        source: "/events/static/:path*",
        destination: "https://eu-assets.i.posthog.com/static/:path*",
      },
      {
        source: "/events/array/:path*",
        destination: "https://eu-assets.i.posthog.com/array/:path*",
      },
      {
        source: "/events/:path*",
        destination: "https://eu.i.posthog.com/:path*",
      },
    ])
  })

  it("infers the PostHog region from the configured host", () => {
    expect(getPostHogRegionForHost("https://eu.i.posthog.com")).toBe("eu")
    expect(getPostHogRegionForHost("https://us.i.posthog.com")).toBe("us")
    expect(getPostHogRegionForHost()).toBe("us")
  })
})
