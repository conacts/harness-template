import { createApiApp, type IngressRateLimitStore } from "@repo/api"
import { describe, expect, it, vi } from "vitest"

import { createApiIngressRateLimitOptions } from "./ingress-rate-limit.js"

const identitySecret = "test-trusted-ingress-secret-at-least-32-characters"
const sharedStore = {
  consume: vi.fn<IngressRateLimitStore["consume"]>(async () => ({
    allowed: true,
    remaining: 1,
    resetAt: 1_000,
  })),
} satisfies IngressRateLimitStore

describe("API ingress rate-limit configuration", () => {
  it.each([
    { isDeploymentRuntime: true, nodeEnv: "development" as const },
    { isDeploymentRuntime: false, nodeEnv: "production" as const },
  ])("injects a shared store in hosted or production runtimes", async (runtime) => {
    const createSharedStore = vi.fn<() => Promise<IngressRateLimitStore>>(async () => sharedStore)
    const ingressRateLimit = await createApiIngressRateLimitOptions({
      ...runtime,
      createSharedStore,
      identitySecret,
    })

    expect(ingressRateLimit).toEqual({
      store: sharedStore,
      trustedIdentitySecret: identitySecret,
    })
    expect(createSharedStore).toHaveBeenCalledOnce()
    expect(() =>
      createApiApp({
        ingressRateLimit,
        logger: false,
        requireSharedIngressRateLimitStore: true,
      })
    ).not.toThrow()
  })

  it("uses a local memory store while still verifying trusted browser identity", async () => {
    const createSharedStore = vi.fn<() => Promise<IngressRateLimitStore>>(async () => sharedStore)

    const ingressRateLimit = await createApiIngressRateLimitOptions({
      createSharedStore,
      identitySecret,
      isDeploymentRuntime: false,
      nodeEnv: "test",
    })

    expect(ingressRateLimit.trustedIdentitySecret).toBe(identitySecret)
    await expect(
      ingressRateLimit.store.consume({
        key: "test",
        limit: 1,
        now: 1_000,
        windowMs: 1_000,
      })
    ).resolves.toMatchObject({ allowed: true })
    expect(createSharedStore).not.toHaveBeenCalled()
  })

  it("fails startup when the shared store cannot be created", async () => {
    await expect(
      createApiIngressRateLimitOptions({
        createSharedStore: async () => {
          throw new Error("PostgreSQL is unavailable")
        },
        identitySecret,
        isDeploymentRuntime: true,
        nodeEnv: "production",
      })
    ).rejects.toThrow("PostgreSQL is unavailable")
  })
})
