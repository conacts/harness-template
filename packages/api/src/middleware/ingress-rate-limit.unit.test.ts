import { Hono } from "hono"
import { describe, expect, it, vi } from "vitest"

import {
  classifyIngressRoute,
  createIngressRateLimitMiddleware,
  createMemoryIngressRateLimitStore,
  type IngressRateLimitStore,
} from "./ingress-rate-limit.js"
import { createApiApp } from "../app.js"

describe("ingress route policy", () => {
  it("keeps the Better Auth surface delegated while classifying every ingress class", () => {
    expect(classifyIngressRoute("/health")).toBe("public")
    expect(classifyIngressRoute("/api/auth/sign-in/email")).toBe("session")
    expect(classifyIngressRoute("/documents")).toBe("api_key")
    expect(classifyIngressRoute("/webhooks/stripe")).toBe("webhook")
    expect(classifyIngressRoute("/api/cron/organization-digest")).toBe("cron")
    expect(classifyIngressRoute("/unregistered")).toBe("internal")
  })
})

describe("ingress rate-limit enforcement", () => {
  it("leaves Better Auth rate-limit behavior untouched", async () => {
    const consume = vi.fn()
    const app = new Hono()
    app.use("*", createIngressRateLimitMiddleware({ store: { consume } }))
    app.post("/api/auth/sign-in/email", (c) => c.json({ ok: true }))

    const response = await app.request("http://api.test/api/auth/sign-in/email", {
      method: "POST",
    })

    expect(response.status).toBe(200)
    expect(consume).not.toHaveBeenCalled()
  })

  it("requires a shared store when the host marks its runtime as production", () => {
    expect(() =>
      createApiApp({
        logger: false,
        requireSharedIngressRateLimitStore: true,
      })
    ).toThrow("Ingress rate limiting requires a shared IngressRateLimitStore in this runtime.")
  })

  it("allows, limits before a side effect, and recovers after the window", async () => {
    let now = 1_000
    const sideEffect = vi.fn()
    const app = new Hono()
    app.use(
      "*",
      createIngressRateLimitMiddleware({
        clock: () => now,
        policies: {
          public: { enforcement: "enforce", max: 1, routeClass: "public", windowMs: 1_000 },
        },
        store: createMemoryIngressRateLimitStore(),
      })
    )
    app.post("/health", (c) => {
      sideEffect()
      return c.json({ ok: true })
    })

    const allowed = await app.request("http://api.test/health", {
      headers: { "x-vercel-forwarded-for": "198.51.100.10" },
      method: "POST",
    })
    const limited = await app.request("http://api.test/health", {
      headers: { "x-vercel-forwarded-for": "198.51.100.10" },
      method: "POST",
    })
    now += 1_000
    const recovered = await app.request("http://api.test/health", {
      headers: { "x-vercel-forwarded-for": "198.51.100.10" },
      method: "POST",
    })

    expect(allowed.status).toBe(200)
    expect(limited.status).toBe(429)
    expect(limited.headers.get("Retry-After")).toBe("1")
    expect(await limited.json()).toEqual({
      code: "RATE_LIMITED",
      error: "Too many requests. Please retry later.",
    })
    expect(recovered.status).toBe(200)
    expect(sideEffect).toHaveBeenCalledTimes(2)
  })

  it("does not let unverified API keys create separate ingress buckets", async () => {
    const consume = vi.fn<IngressRateLimitStore["consume"]>(async () => ({
      allowed: true,
      remaining: 9,
      resetAt: 2_000,
    }))
    const app = new Hono()
    app.use("*", createIngressRateLimitMiddleware({ store: { consume } }))
    app.get("/documents", (c) => c.json({ ok: true }))

    await app.request("http://api.test/documents", {
      headers: { "x-api-key": "org_test_secret_value" },
    })
    await app.request("http://api.test/documents", {
      headers: { "x-api-key": "org_test_another_secret" },
    })

    expect(consume).toHaveBeenCalledWith(
      expect.objectContaining({ key: expect.not.stringContaining("org_test_secret_value") })
    )
    expect(consume.mock.calls[0]?.[0]?.key).toMatch(/^ingress:api_key:[a-f0-9]{64}$/)
    expect(consume.mock.calls[1]?.[0]?.key).toBe(consume.mock.calls[0]?.[0]?.key)
  })
})
