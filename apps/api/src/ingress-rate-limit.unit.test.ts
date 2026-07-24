import { createApiApp, type IngressRateLimitStore } from "@repo/api"
import { describe, expect, it, vi } from "vitest"

import { createApiIngressRateLimitOptions } from "./ingress-rate-limit.js"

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
    })

    expect(ingressRateLimit).toEqual({ store: sharedStore })
    expect(createSharedStore).toHaveBeenCalledOnce()
    expect(() =>
      createApiApp({
        ingressRateLimit,
        logger: false,
        requireSharedIngressRateLimitStore: true,
      })
    ).not.toThrow()
  })

  it("leaves local development and tests on the in-memory app default", async () => {
    const createSharedStore = vi.fn<() => Promise<IngressRateLimitStore>>(async () => sharedStore)

    await expect(
      createApiIngressRateLimitOptions({
        createSharedStore,
        isDeploymentRuntime: false,
        nodeEnv: "test",
      })
    ).resolves.toBeUndefined()
    expect(createSharedStore).not.toHaveBeenCalled()
  })

  it("fails startup when the shared store cannot be created", async () => {
    await expect(
      createApiIngressRateLimitOptions({
        createSharedStore: async () => {
          throw new Error("PostgreSQL is unavailable")
        },
        isDeploymentRuntime: true,
        nodeEnv: "production",
      })
    ).rejects.toThrow("PostgreSQL is unavailable")
  })
})
