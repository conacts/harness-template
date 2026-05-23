import { describe, expect, it } from "vitest"

import { resolvePostHogHosts, resolvePostHogIngestHost } from "./next-config.js"

describe("resolvePostHogHosts", () => {
  it("maps the US PostHog UI host to cloud ingest and asset hosts", () => {
    expect(resolvePostHogHosts("https://us.posthog.com")).toEqual({
      assetsHost: "https://us-assets.i.posthog.com",
      ingestHost: "https://us.i.posthog.com",
      uiHost: "https://us.posthog.com",
    })
  })

  it("maps the EU PostHog UI host to cloud ingest and asset hosts", () => {
    expect(resolvePostHogHosts("https://eu.posthog.com/")).toEqual({
      assetsHost: "https://eu-assets.i.posthog.com",
      ingestHost: "https://eu.i.posthog.com",
      uiHost: "https://eu.posthog.com",
    })
  })

  it("uses self-hosted PostHog origins for ingest and assets", () => {
    expect(resolvePostHogHosts("https://posthog.internal.example/path")).toEqual({
      assetsHost: "https://posthog.internal.example",
      ingestHost: "https://posthog.internal.example",
      uiHost: "https://posthog.internal.example",
    })
  })
})

describe("resolvePostHogIngestHost", () => {
  it("defaults to the US cloud ingest host", () => {
    expect(resolvePostHogIngestHost()).toBe("https://us.i.posthog.com")
  })
})
