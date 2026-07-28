import { describe, expect, it } from "vitest"

import { browserSecurityHeaders, createContentSecurityPolicy, isRequestId } from "./index.js"

describe("browser security policy", () => {
  it("uses a nonce-based production CSP without unsafe script allowlists", () => {
    const policy = createContentSecurityPolicy({ nonce: "nonce_123" })

    expect(policy).toContain("default-src 'self'")
    expect(policy).toContain("connect-src 'self' https://vitals.vercel-insights.com")
    expect(policy).toContain("script-src 'self' 'nonce-nonce_123'")
    expect(policy).toContain("style-src 'self' 'nonce-nonce_123'")
    expect(policy).toContain("style-src-attr 'unsafe-inline'")
    expect(policy).toContain("object-src 'none'")
    expect(readDirective(policy, "script-src")).not.toContain("unsafe-inline")
    expect(readDirective(policy, "style-src")).not.toContain("unsafe-inline")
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

  it("permits the Vercel Toolbar only when explicitly enabled", () => {
    const baseline = createContentSecurityPolicy({ nonce: "nonce_123" })
    const toolbarPolicy = createContentSecurityPolicy({
      hasVercelToolbar: true,
      nonce: "nonce_123",
    })

    expect(baseline).not.toContain("https://vercel.live")
    expect(toolbarPolicy).toContain(
      "connect-src 'self' https://vitals.vercel-insights.com https://vercel.live wss://ws-us3.pusher.com"
    )
    expect(toolbarPolicy).toContain("font-src 'self' https://vercel.live https://assets.vercel.com")
    expect(toolbarPolicy).toContain("frame-src 'self' https://vercel.live")
    expect(toolbarPolicy).toContain(
      "img-src 'self' blob: data: https://vercel.live https://vercel.com"
    )
    expect(readDirective(toolbarPolicy, "script-src")).toBe(
      "script-src 'self' 'nonce-nonce_123' https://vercel.live"
    )
    expect(readDirective(toolbarPolicy, "style-src")).toBe(
      "style-src 'self' https://vercel.live 'unsafe-inline'"
    )
    expect(readDirective(toolbarPolicy, "script-src")).not.toContain("unsafe-inline")
  })

  it("limits unsafe-eval to the development runtime", () => {
    expect(createContentSecurityPolicy({ isDevelopment: true, nonce: "nonce_123" })).toContain(
      "'unsafe-eval'"
    )
  })

  it("accepts only bounded request identifiers", () => {
    expect(isRequestId("browser-abc_123")).toBe(true)
    expect(isRequestId("contains spaces")).toBe(false)
    expect(isRequestId("browser.review")).toBe(false)
    expect(isRequestId("x".repeat(129))).toBe(false)
  })
})

function readDirective(policy: string, name: string): string {
  const directive = policy.split("; ").find((candidate) => candidate.startsWith(`${name} `))

  if (directive === undefined || directive.length === 0) {
    throw new Error(`Missing ${name} directive in CSP.`)
  }

  return directive
}
