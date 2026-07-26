import { afterEach, describe, expect, it, vi } from "vitest"

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe("auth environment", () => {
  it("resolves the trusted app origin from branch-preview related-project metadata", async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-at-least-thirty-two-characters")
    vi.stubEnv("BETTER_AUTH_URL", "https://api-preview.example.test")
    vi.stubEnv("DATABASE_URL", "postgresql://user:password@127.0.0.1:5432/auth_preview_test")
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "")
    vi.stubEnv("NODE_ENV", "test")
    vi.stubEnv("VERCEL_APP_PROJECT_NAME", "harness-template-app")
    vi.stubEnv("VERCEL_ENV", "preview")
    vi.stubEnv(
      "VERCEL_RELATED_PROJECTS",
      JSON.stringify([
        {
          project: {
            id: "prj_app",
            name: "harness-template-app",
          },
          production: {},
          preview: {
            branch: "harness-template-app-git-feature.vercel.app",
            customEnvironment: "app-staging.example.test",
          },
        },
      ])
    )

    const { env, trustedAppOrigins } = await import("./env.js")

    expect(env.NEXT_PUBLIC_APP_URL).toBe("https://app-staging.example.test")
    expect(trustedAppOrigins).toEqual([
      "https://app-staging.example.test",
      "https://harness-template-app-git-feature.vercel.app",
    ])
  })

  it("uses only the explicit trusted origin in a self-hosted runtime", async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-at-least-thirty-two-characters")
    vi.stubEnv("BETTER_AUTH_URL", "http://staging.local:4101")
    vi.stubEnv("DATABASE_URL", "postgresql://user:password@postgres:5432/auth_staging")
    vi.stubEnv("DEPLOYMENT_RUNTIME", "self-hosted")
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://staging.local:4100")
    vi.stubEnv("NODE_ENV", "production")
    vi.stubEnv("VERCEL_APP_PROJECT_NAME", "harness-template-app")
    vi.stubEnv("VERCEL_ENV", "preview")
    vi.stubEnv(
      "VERCEL_RELATED_PROJECTS",
      JSON.stringify([
        {
          project: {
            id: "prj_app",
            name: "harness-template-app",
          },
          production: {},
          preview: {
            branch: "stale-app.vercel.app",
          },
        },
      ])
    )

    const { env, trustedAppOrigins } = await import("./env.js")

    expect(env.NEXT_PUBLIC_APP_URL).toBe("http://staging.local:4100")
    expect(trustedAppOrigins).toEqual(["http://staging.local:4100"])
  })

  it("rejects non-HTTP self-hosted auth origins", async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-at-least-thirty-two-characters")
    vi.stubEnv("BETTER_AUTH_URL", "http://staging.local:4101")
    vi.stubEnv("DATABASE_URL", "postgresql://user:password@postgres:5432/auth_staging")
    vi.stubEnv("DEPLOYMENT_RUNTIME", "self-hosted")
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "ftp://staging.local:4100")
    vi.stubEnv("NODE_ENV", "production")

    await expect(import("./env.js")).rejects.toThrow("Expected an HTTP or HTTPS URL.")
  })
})
