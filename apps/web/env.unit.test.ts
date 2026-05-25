import { afterEach, describe, expect, it, vi } from "vitest"

describe("web env", () => {
  afterEach(() => {
    vi.resetModules()
    vi.unstubAllEnvs()
  })

  it("allows Vercel builds before the product app project is linked", async () => {
    vi.stubEnv("VERCEL", "1")
    vi.stubEnv("VERCEL_ENV", "preview")
    vi.stubEnv("VERCEL_RELATED_PROJECTS", "[]")
    vi.stubEnv("VERCEL_URL", "harness-template-web-git-feature.vercel.app")
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.example.com")
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "")

    const { env } = await import("./env")

    expect(env.NEXT_PUBLIC_API_URL).toBe("https://api.example.com")
    expect(env.NEXT_PUBLIC_APP_URL).toBeUndefined()
    expect(env.NEXT_PUBLIC_WEB_URL).toBe("https://harness-template-web-git-feature.vercel.app")
  })

  it("keeps an explicit product app URL when one is configured", async () => {
    vi.stubEnv("VERCEL", "1")
    vi.stubEnv("VERCEL_ENV", "preview")
    vi.stubEnv("VERCEL_RELATED_PROJECTS", "[]")
    vi.stubEnv("VERCEL_URL", "harness-template-web-git-feature.vercel.app")
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.example.com")
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.example.com")

    const { env } = await import("./env")

    expect(env.NEXT_PUBLIC_APP_URL).toBe("https://app.example.com")
  })
})
