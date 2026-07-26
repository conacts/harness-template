import { describe, expect, it } from "vitest"

import { shouldUseSecureAuthCookies } from "./cookie-security.js"

describe("auth cookie security", () => {
  it("keeps cookies usable on explicit HTTP staging origins", () => {
    expect(shouldUseSecureAuthCookies("http://staging.local:4101")).toBe(false)
  })

  it("requires secure cookies on HTTPS deployments", () => {
    expect(shouldUseSecureAuthCookies("https://api.example.test")).toBe(true)
  })
})
