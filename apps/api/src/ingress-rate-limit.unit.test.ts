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
  it("injects a shared store when required by runtime policy", async () => {
    const createSharedStore = vi.fn<() => Promise<IngressRateLimitStore>>(async () => sharedStore)
    const ingressRateLimit = await createApiIngressRateLimitOptions({
      createSharedStore,
      identitySecret,
      requireSharedStore: true,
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
      requireSharedStore: false,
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
        requireSharedStore: true,
      })
    ).rejects.toThrow("PostgreSQL is unavailable")
  })
})
