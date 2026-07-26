import { afterEach, describe, expect, it, vi } from "vitest"

describe("API env", () => {
  afterEach(() => {
    vi.resetModules()
    vi.unstubAllEnvs()
  })

  it("uses explicit self-hosted services without harness or Vercel URL discovery", async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "self-hosted-auth-secret-at-least-32-characters")
    vi.stubEnv("BETTER_AUTH_URL", "http://staging.local:4101")
    vi.stubEnv("DATABASE_URL", "postgresql://user:password@postgres:5432/harness")
    vi.stubEnv("DEPLOYMENT_RUNTIME", "self-hosted")
    vi.stubEnv("HOST", "0.0.0.0")
    vi.stubEnv("INGRESS_RATE_LIMIT_IDENTITY_SECRET", "self-hosted-ingress-secret-32-characters")
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://staging.local:4101")
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://staging.local:4100")
    vi.stubEnv("NEXT_PUBLIC_WEB_URL", "http://staging.local:4102")
    vi.stubEnv("NODE_ENV", "production")
    vi.stubEnv("PORT", "4101")
    vi.stubEnv("VERCEL", "1")
    vi.stubEnv("VERCEL_ENV", "preview")
    vi.stubEnv("VERCEL_RELATED_PROJECTS", "[]")
    vi.stubEnv("VERCEL_URL", "stale-api.vercel.app")

    const { deploymentRuntime, env } = await import("./env.js")

    expect(deploymentRuntime).toEqual({ kind: "self-hosted" })
    expect(env.NEXT_PUBLIC_API_URL).toBe("http://staging.local:4101")
    expect(env.NEXT_PUBLIC_APP_URL).toBe("http://staging.local:4100")
    expect(env.NEXT_PUBLIC_WEB_URL).toBe("http://staging.local:4102")
    expect(env.HARNESS_API_URL).toBeUndefined()
    expect(env.HOST).toBe("0.0.0.0")
    expect(env.PORT).toBe("4101")
  })

  it("requires container ingress binding for self-hosted deployments", async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "self-hosted-auth-secret-at-least-32-characters")
    vi.stubEnv("BETTER_AUTH_URL", "http://staging.local:4101")
    vi.stubEnv("DATABASE_URL", "postgresql://user:password@postgres:5432/harness")
    vi.stubEnv("DEPLOYMENT_RUNTIME", "self-hosted")
    vi.stubEnv("HOST", "")
    vi.stubEnv("INGRESS_RATE_LIMIT_IDENTITY_SECRET", "self-hosted-ingress-secret-32-characters")
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://staging.local:4101")
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://staging.local:4100")
    vi.stubEnv("NEXT_PUBLIC_WEB_URL", "http://staging.local:4102")
    vi.stubEnv("NODE_ENV", "production")
    vi.stubEnv("PORT", "4101")

    await expect(import("./env.js")).rejects.toThrow(
      "Self-hosted API deployments must set HOST=0.0.0.0 for container ingress."
    )
  })

  it("rejects non-HTTP self-hosted service URLs", async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "self-hosted-auth-secret-at-least-32-characters")
    vi.stubEnv("BETTER_AUTH_URL", "ftp://staging.local:4101")
    vi.stubEnv("DATABASE_URL", "postgresql://user:password@postgres:5432/harness")
    vi.stubEnv("DEPLOYMENT_RUNTIME", "self-hosted")
    vi.stubEnv("HOST", "0.0.0.0")
    vi.stubEnv("INGRESS_RATE_LIMIT_IDENTITY_SECRET", "self-hosted-ingress-secret-32-characters")
    vi.stubEnv("NEXT_PUBLIC_API_URL", "ftp://staging.local:4101")
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "http://staging.local:4100")
    vi.stubEnv("NEXT_PUBLIC_WEB_URL", "http://staging.local:4102")
    vi.stubEnv("NODE_ENV", "production")

    await expect(import("./env.js")).rejects.toThrow("Expected an HTTP or HTTPS URL.")
  })

  it("preserves an explicit loopback host override for local production-style runs", async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", "local-auth-secret-at-least-32-characters")
    vi.stubEnv("BETTER_AUTH_URL", "https://api.localhost:1355")
    vi.stubEnv(
      "DATABASE_URL",
      "postgresql://user:password@localhost:5433/harness_local_environment"
    )
    vi.stubEnv("HARNESS_API_DIRECT_URL", "http://127.0.0.1:4101")
    vi.stubEnv("HARNESS_API_HOST", "127.0.0.1")
    vi.stubEnv("HARNESS_API_PORT", "4101")
    vi.stubEnv("HARNESS_API_SERVICE_NAME", "api.localhost")
    vi.stubEnv("HARNESS_API_URL", "https://api.localhost:1355")
    vi.stubEnv("HARNESS_WORKSPACE", "local-environment")
    vi.stubEnv("HOST", "127.0.0.1")
    vi.stubEnv("INGRESS_RATE_LIMIT_IDENTITY_SECRET", "local-ingress-secret-at-least-32-characters")
    vi.stubEnv("NEXT_PUBLIC_API_URL", "https://api.localhost:1355")
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://app.localhost:1355")
    vi.stubEnv("NEXT_PUBLIC_WEB_URL", "https://web.localhost:1355")
    vi.stubEnv("NODE_ENV", "production")
    vi.stubEnv("PORT", "4101")

    const { deploymentRuntime, env } = await import("./env.js")

    expect(deploymentRuntime).toEqual({ kind: "local" })
    expect(env.HOST).toBe("127.0.0.1")
  })
})
