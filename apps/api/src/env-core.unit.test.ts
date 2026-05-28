import { describe, expect, it } from "vitest"

import { createApiEnv, type ApiEnvInput } from "./env-core.js"

const localEnv = {
  BETTER_AUTH_SECRET: "test-secret-with-at-least-32-chars",
  BETTER_AUTH_URL: "http://127.0.0.1:4100",
  DATABASE_URL: "postgresql://user:password@127.0.0.1:5432/harness_test",
  HARNESS_API_DIRECT_URL: "http://127.0.0.1:4100",
  HARNESS_API_HOST: "127.0.0.1",
  HARNESS_API_PORT: "4100",
  HARNESS_API_SERVICE_NAME: "api-test",
  HARNESS_API_URL: "http://127.0.0.1:4100",
  HARNESS_WORKSPACE: "test-workspace",
  NEXT_PUBLIC_API_URL: "http://127.0.0.1:4100",
  NEXT_PUBLIC_APP_URL: "http://127.0.0.1:3000",
  NEXT_PUBLIC_WEB_URL: "http://127.0.0.1:3001",
} satisfies ApiEnvInput

describe("createApiEnv", () => {
  it("accepts the generated local harness API environment", () => {
    const env = createApiEnv(localEnv)

    expect(env.NODE_ENV).toBe("development")
    expect(env.HARNESS_API_SERVICE_NAME).toBe("api-test")
    expect(env.NEXT_PUBLIC_API_URL).toBe("http://127.0.0.1:4100")
  })

  it("fails loudly when required local harness variables are missing", () => {
    const { HARNESS_API_URL: _missingApiUrl, ...missingHarnessUrl } = localEnv

    expect(() => createApiEnv(missingHarnessUrl)).toThrow(
      /Run `pnpm runtime:setup` before API build or dev commands\.[\s\S]*HARNESS_API_URL/
    )
  })

  it("uses Vercel self URL defaults without requiring local harness variables", () => {
    const env = createApiEnv({
      BETTER_AUTH_SECRET: localEnv.BETTER_AUTH_SECRET,
      DATABASE_URL: localEnv.DATABASE_URL,
      NEXT_PUBLIC_APP_URL: "https://app.example.com",
      NEXT_PUBLIC_WEB_URL: "https://www.example.com",
      VERCEL: "1",
      VERCEL_URL: "api-preview.vercel.app",
    })

    expect(env.BETTER_AUTH_URL).toBe("https://api-preview.vercel.app")
    expect(env.NEXT_PUBLIC_API_URL).toBe("https://api-preview.vercel.app")
    expect(env.NEXT_PUBLIC_APP_URL).toBe("https://app.example.com")
  })

  it("rejects mismatched public and Better Auth API origins", () => {
    expect(() =>
      createApiEnv({
        ...localEnv,
        BETTER_AUTH_URL: "http://127.0.0.1:4101",
      })
    ).toThrow(/BETTER_AUTH_URL must match NEXT_PUBLIC_API_URL/)
  })
})
