import { describe, expect, it } from "vitest"

import { browserSecurityHeaders, createContentSecurityPolicy, isRequestId } from "./index.js"

describe("browser security policy", () => {
  it("uses a nonce-based production CSP without unsafe script allowlists", () => {
    const policy = createContentSecurityPolicy({ nonce: "nonce_123" })

    expect(policy).toContain("default-src 'self'")
    expect(policy).toContain("connect-src 'self' https://vitals.vercel-insights.com")
    expect(policy).toContain("script-src 'self' 'nonce-nonce_123'")
    expect(policy).toContain("style-src 'self' 'nonce-nonce_123'")
    expect(policy).toContain("object-src 'none'")
    expect(policy).not.toContain("unsafe-inline")
    expect(policy).not.toContain("unsafe-eval")
    expect(browserSecurityHeaders).toMatchObject({
      "x-content-type-options": "nosniff",
      "x-frame-options": "DENY",
    })
  })

  it("permits Google Analytics only when the configured provider is enabled", () => {
    const policy = createContentSecurityPolicy({
      hasGoogleAnalytics: true,
      nonce: "nonce_123",
    })

    expect(policy).toContain("https://www.googletagmanager.com")
    expect(policy).toContain("https://www.google-analytics.com")
  })

  it("limits unsafe-eval to the development runtime", () => {
    expect(createContentSecurityPolicy({ isDevelopment: true, nonce: "nonce_123" })).toContain(
      "'unsafe-eval'"
    )
  })

  it("accepts only bounded request identifiers", () => {
    expect(isRequestId("browser-abc_123")).toBe(true)
    expect(isRequestId("contains spaces")).toBe(false)
    expect(isRequestId("x".repeat(129))).toBe(false)
  })
})
