import { describe, expect, it } from "vitest"
import { z } from "zod"

import { env } from "../env"

const browserSecurityEnvSchema = z.object({
  HARNESS_APP_URL: z.url(),
})

describe("deployed browser security baseline", () => {
  it("serves the sign-in page with nonce CSP, security headers, and a correlation id", async () => {
    const browserEnv = browserSecurityEnvSchema.parse(env)
    const response = await fetch(new URL("/sign-in", browserEnv.HARNESS_APP_URL), {
      headers: {
        "x-request-id": "browser-security-e2e-123",
      },
    })
    const policy = response.headers.get("content-security-policy") ?? ""

    expect(response.ok).toBe(true)
    expect(response.headers.get("x-request-id")).toBe("browser-security-e2e-123")
    expect(response.headers.get("x-content-type-options")).toBe("nosniff")
    expect(response.headers.get("x-frame-options")).toBe("DENY")
    expect(response.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin")
    expect(response.headers.get("permissions-policy")).toContain("camera=()")
    expect(policy).toContain("default-src 'self'")
    expect(policy).toMatch(/script-src 'self' 'nonce-browser-[A-Za-z0-9-]+'/)
    expect(policy).toContain("object-src 'none'")
    expect(policy).not.toContain("unsafe-inline")
  })
})
