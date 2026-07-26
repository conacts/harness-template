import { afterEach, describe, expect, it, vi } from "vitest"

describe("app env", () => {
  afterEach(() => {
    vi.resetModules()
    vi.unstubAllEnvs()
  })

  it("uses explicit self-hosted services without harness or Vercel URL discovery", async () => {
    vi.stubEnv("DEPLOYMENT_RUNTIME", "self-hosted")
    vi.stubEnv("INGRESS_RATE_LIMIT_IDENTITY_SECRET", "self-hosted-ingress-secret-32-characters")
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://staging.local:4101")
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://staging.local:4100")
    vi.stubEnv("NEXT_PUBLIC_WEB_URL", "http://staging.local:4102")
    vi.stubEnv("NODE_ENV", "production")
    vi.stubEnv("PORT", "4100")
    vi.stubEnv("VERCEL", "1")
    vi.stubEnv("VERCEL_ENV", "preview")
    vi.stubEnv("VERCEL_RELATED_PROJECTS", "[]")
    vi.stubEnv("VERCEL_URL", "stale-app.vercel.app")

    const { env } = await import("./env.js")

    expect(env.NEXT_PUBLIC_API_URL).toBe("http://staging.local:4101")
    expect(env.NEXT_PUBLIC_APP_URL).toBe("http://staging.local:4100")
    expect(env.NEXT_PUBLIC_WEB_URL).toBe("http://staging.local:4102")
    expect(env.HARNESS_APP_URL).toBeUndefined()
    expect(env.PORT).toBe("4100")
  })

  it("rejects non-HTTP self-hosted origins", async () => {
    vi.stubEnv("DEPLOYMENT_RUNTIME", "self-hosted")
    vi.stubEnv("INGRESS_RATE_LIMIT_IDENTITY_SECRET", "self-hosted-ingress-secret-32-characters")
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://staging.local:4101")
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "ftp://staging.local:4100")
    vi.stubEnv("NEXT_PUBLIC_WEB_URL", "http://staging.local:4102")
    vi.stubEnv("NODE_ENV", "production")

    await expect(import("./env.js")).rejects.toThrow("Expected an HTTP or HTTPS URL.")
  })
})
