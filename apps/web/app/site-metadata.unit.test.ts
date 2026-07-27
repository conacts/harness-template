import { describe, expect, it } from "vitest"

import { createWebPublicIdentity } from "./site-metadata"

describe("createWebPublicIdentity", () => {
  it.each([
    ["local Portless", "https://harness-builder-har-173-web.localhost:1355"],
    ["self-hosted", "http://staging.local:4102/"],
    ["Vercel preview", "https://harness-template-web-git-feature.vercel.app"],
    ["Vercel production", "https://www.example.com/docs?source=deployment"],
  ])("uses the normalized %s web origin for every public URL", (_runtime, webUrl) => {
    const identity = createWebPublicIdentity(webUrl)
    const expectedUrl = new URL("/", webUrl).toString()
    const canonicalUrl = identity.metadata.alternates?.canonical

    expect(identity.metadata.metadataBase?.toString()).toBe(expectedUrl)
    expect(canonicalUrl).toBeInstanceOf(URL)
    expect(canonicalUrl instanceof URL ? canonicalUrl.href : canonicalUrl).toBe(expectedUrl)
    expect(identity.metadata.openGraph?.url?.toString()).toBe(expectedUrl)
    expect(identity.websiteJsonLd.url).toBe(expectedUrl)
  })

  it("cannot substitute the API or authenticated app origins", () => {
    const webUrl = "https://public.example.com"
    const identity = createWebPublicIdentity(webUrl)
    const serializedIdentity = JSON.stringify(identity)

    expect(serializedIdentity).toContain("https://public.example.com/")
    expect(serializedIdentity).not.toContain("https://api.example.com")
    expect(serializedIdentity).not.toContain("https://app.example.com")
  })
})
