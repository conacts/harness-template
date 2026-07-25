import {
  createTrustedIngressHeaders,
  trustedIngressSignatureHeader,
} from "@repo/auth/trusted-ingress"
import { Hono } from "hono"
import { describe, expect, it, vi } from "vitest"

import {
  classifyIngressRoute,
  createIngressRateLimitMiddleware,
  createMemoryIngressRateLimitStore,
  createPostgresIngressRateLimitStore,
  createTrustedIngressRequest,
  type IngressRateLimitStore,
} from "./ingress-rate-limit.js"
import { createApiApp } from "../app.js"

type IngressRateLimitTestQuery = (
  text: string,
  values: readonly unknown[]
) => Promise<{ rows: Array<{ count: number; windowExpiresAt: string }> }>

const trustedIdentitySecret = "test-trusted-ingress-secret-at-least-32-characters"

describe("ingress route policy", () => {
  it("keeps the Better Auth surface delegated while classifying every ingress class", () => {
    expect(classifyIngressRoute("/health")).toBe("liveness")
    expect(classifyIngressRoute("/ready")).toBe("public")
    expect(classifyIngressRoute("/api/auth/sign-in/email")).toBe("session")
    expect(classifyIngressRoute("/documents")).toBe("api_key")
    expect(classifyIngressRoute("/webhooks/stripe")).toBe("webhook")
    expect(classifyIngressRoute("/api/cron/organization-digest")).toBe("cron")
    expect(classifyIngressRoute("/unregistered")).toBe("internal")
  })
})

describe("trusted ingress request forwarding", () => {
  it("reconstructs a brand-incompatible POST request without losing its body", async () => {
    const payload = { email: "local-owner@harness.test", password: "not-a-real-password" }
    const request = Object.create(Request.prototype) as Request

    Object.defineProperties(request, {
      body: { value: new Blob([JSON.stringify(payload)]).stream() },
      headers: { value: new Headers({ "content-type": "application/json" }) },
      method: { value: "POST" },
      signal: { value: new AbortController().signal },
      url: { value: "http://api.test/api/auth/sign-in/email" },
    })

    expect(() => new Request(request)).toThrow(/private member/)

    const forwarded = createTrustedIngressRequest(request, {})

    expect(forwarded.method).toBe("POST")
    expect(forwarded.url).toBe("http://api.test/api/auth/sign-in/email")
    expect(forwarded.headers.get("content-type")).toBe("application/json")
    await expect(forwarded.json()).resolves.toEqual(payload)
  })
})

describe("ingress rate-limit enforcement", () => {
  it("leaves Better Auth rate-limit behavior untouched", async () => {
    const consume = vi.fn<IngressRateLimitStore["consume"]>()
    const app = new Hono()
    app.use("*", createIngressRateLimitMiddleware({ store: { consume } }))
    app.post("/api/auth/sign-in/email", (c) => c.json({ ok: true }))

    const response = await app.request("http://api.test/api/auth/sign-in/email", {
      method: "POST",
    })

    expect(response.status).toBe(200)
    expect(consume).not.toHaveBeenCalled()
  })

  it("keeps process liveness independent from the rate-limit store", async () => {
    const consume = vi.fn<IngressRateLimitStore["consume"]>(async () => {
      throw new Error("Rate-limit store unavailable")
    })
    const app = new Hono()
    app.use("*", createIngressRateLimitMiddleware({ store: { consume } }))
    app.get("/health", (c) => c.json({ ok: true }))

    const response = await app.request("http://api.test/health")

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

  it("requires a trusted server identity secret in production", () => {
    expect(() =>
      createApiApp({
        ingressRateLimit: {
          store: createMemoryIngressRateLimitStore(),
        },
        logger: false,
        requireSharedIngressRateLimitStore: true,
      })
    ).toThrow("Ingress rate limiting requires a trusted server identity secret in this runtime.")
  })

  it("allows, limits before a side effect, and recovers after the window", async () => {
    let now = 1_000
    const sideEffect = vi.fn<() => void>()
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
    app.post("/ready", (c) => {
      sideEffect()
      return c.json({ ok: true })
    })

    const allowed = await app.request("http://api.test/ready", {
      headers: { "x-vercel-forwarded-for": "198.51.100.10" },
      method: "POST",
    })
    const limited = await app.request("http://api.test/ready", {
      headers: { "x-vercel-forwarded-for": "198.51.100.10" },
      method: "POST",
    })
    now += 1_000
    const recovered = await app.request("http://api.test/ready", {
      headers: { "x-vercel-forwarded-for": "198.51.100.10" },
      method: "POST",
    })

    expect(allowed.status).toBe(200)
    expect(allowed.headers.get("RateLimit-Limit")).toBe("1")
    expect(allowed.headers.get("RateLimit-Remaining")).toBe("0")
    expect(allowed.headers.get("RateLimit-Reset")).toBe("1")
    expect(limited.status).toBe(429)
    expect(limited.headers.get("RateLimit-Reset")).toBe("1")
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

  it("does not let unverified session cookies create separate ingress buckets", async () => {
    const app = new Hono()
    app.use(
      "*",
      createIngressRateLimitMiddleware({
        policies: {
          session: { enforcement: "enforce", max: 1, routeClass: "session", windowMs: 1_000 },
        },
        store: createMemoryIngressRateLimitStore(),
      })
    )
    app.get("/identity", (c) => c.json({ ok: true }))

    const first = await app.request("http://api.test/identity", {
      headers: {
        cookie: "better-auth.session_token=unverified_one",
        "x-vercel-forwarded-for": "198.51.100.10",
      },
    })
    const rotatedCookie = await app.request("http://api.test/identity", {
      headers: {
        cookie: "__Secure-better-auth.session_token=unverified_two",
        "x-vercel-forwarded-for": "198.51.100.10",
      },
    })
    const otherClient = await app.request("http://api.test/identity", {
      headers: {
        cookie: "better-auth.session_token=unverified_two",
        "x-vercel-forwarded-for": "198.51.100.11",
      },
    })

    expect(first.status).toBe(200)
    expect(rotatedCookie.status).toBe(429)
    expect(otherClient.status).toBe(200)
  })

  it("preserves separate browser buckets across a trusted server-side hop", async () => {
    const now = 1_750_000_000_000
    const app = new Hono()
    app.use(
      "*",
      createIngressRateLimitMiddleware({
        clock: () => now,
        policies: {
          session: { enforcement: "enforce", max: 1, routeClass: "session", windowMs: 1_000 },
        },
        store: createMemoryIngressRateLimitStore(),
        trustedIdentitySecret,
      })
    )
    app.get("/identity", (c) => c.json({ ok: true }))

    const requestFromBrowser = (clientIp: string) => {
      const headers = createTrustedIngressHeaders({
        clientIp,
        now,
        secret: trustedIdentitySecret,
      })
      headers.set("x-vercel-forwarded-for", "203.0.113.50")

      return app.request("http://api.test/identity", { headers })
    }

    expect((await requestFromBrowser("198.51.100.10")).status).toBe(200)
    expect((await requestFromBrowser("198.51.100.10")).status).toBe(429)
    expect((await requestFromBrowser("198.51.100.11")).status).toBe(200)
  })

  it("ignores a tampered server-side identity and retains the platform bucket", async () => {
    const now = 1_750_000_000_000
    const app = new Hono()
    app.use(
      "*",
      createIngressRateLimitMiddleware({
        clock: () => now,
        policies: {
          public: { enforcement: "enforce", max: 1, routeClass: "public", windowMs: 1_000 },
        },
        store: createMemoryIngressRateLimitStore(),
        trustedIdentitySecret,
      })
    )
    app.get("/ready", (c) => c.json({ ok: true }))

    const tampered = createTrustedIngressHeaders({
      clientIp: "198.51.100.10",
      now,
      secret: trustedIdentitySecret,
    })
    tampered.set(trustedIngressSignatureHeader, "attacker-selected-signature")
    tampered.set("x-vercel-forwarded-for", "203.0.113.50")

    const unsigned = new Headers({
      "x-vercel-forwarded-for": "203.0.113.50",
    })

    expect((await app.request("http://api.test/ready", { headers: tampered })).status).toBe(200)
    expect((await app.request("http://api.test/ready", { headers: unsigned })).status).toBe(429)
  })

  it("passes the verified browser IP to Better Auth and removes internal headers", async () => {
    const now = 1_750_000_000_000
    const authRequestHandler = vi.fn<(request: Request) => Promise<Response>>(async (request) => {
      expect(request.headers.get("x-vercel-forwarded-for")).toBe("198.51.100.10")
      expect(request.headers.has(trustedIngressSignatureHeader)).toBe(false)
      return Response.json({ ok: true })
    })
    const headers = createTrustedIngressHeaders({
      clientIp: "198.51.100.10",
      now,
      secret: trustedIdentitySecret,
    })
    headers.set("x-vercel-forwarded-for", "203.0.113.50")
    const app = createApiApp({
      authRequestHandler,
      ingressRateLimit: {
        clock: () => now,
        store: createMemoryIngressRateLimitStore(),
        trustedIdentitySecret,
      },
      logger: false,
    })

    const response = await app.request("http://api.test/api/auth/session", { headers })

    expect(response.status).toBe(200)
    expect(authRequestHandler).toHaveBeenCalledOnce()
  })

  it.each([
    { path: "/webhooks/stripe", routeClass: "webhook" as const },
    { path: "/api/cron/organization-digest", routeClass: "cron" as const },
  ])(
    "isolates unauthenticated $routeClass traffic from the trusted caller quota",
    async ({ path, routeClass }) => {
      const sideEffect = vi.fn<() => void>()
      const app = new Hono()
      app.use(
        "*",
        createIngressRateLimitMiddleware({
          policies: {
            [routeClass]: { enforcement: "enforce", max: 1, routeClass, windowMs: 1_000 },
          },
          store: createMemoryIngressRateLimitStore(),
        })
      )
      app.post(path, (c) => {
        sideEffect()
        return c.json({ ok: true })
      })

      const attacker = { "x-vercel-forwarded-for": "198.51.100.20" }
      const trustedCaller = { "x-vercel-forwarded-for": "198.51.100.21" }

      expect(
        (await app.request(`http://api.test${path}`, { headers: attacker, method: "POST" })).status
      ).toBe(200)
      expect(
        (await app.request(`http://api.test${path}`, { headers: attacker, method: "POST" })).status
      ).toBe(429)
      expect(
        (
          await app.request(`http://api.test${path}`, {
            headers: trustedCaller,
            method: "POST",
          })
        ).status
      ).toBe(200)
      expect(sideEffect).toHaveBeenCalledTimes(2)
    }
  )

  it("rejects forwarded chains and malformed values as trusted client identities", async () => {
    const app = new Hono()
    app.use(
      "*",
      createIngressRateLimitMiddleware({
        policies: {
          public: { enforcement: "enforce", max: 1, routeClass: "public", windowMs: 1_000 },
        },
        store: createMemoryIngressRateLimitStore(),
      })
    )
    app.get("/ready", (c) => c.json({ ok: true }))

    const forwardedChain = await app.request("http://api.test/ready", {
      headers: { "x-vercel-forwarded-for": "198.51.100.20, 198.51.100.21" },
    })
    const malformed = await app.request("http://api.test/ready", {
      headers: { "x-vercel-forwarded-for": "caller-selected-bucket" },
    })
    const validIp = await app.request("http://api.test/ready", {
      headers: { "x-vercel-forwarded-for": "2001:db8::1" },
    })

    expect(forwardedChain.status).toBe(200)
    expect(malformed.status).toBe(429)
    expect(validIp.status).toBe(200)
  })

  it("maps an atomic PostgreSQL counter row and requests bounded stale cleanup", async () => {
    const query = vi
      .fn<IngressRateLimitTestQuery>()
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [{ count: 2, windowExpiresAt: "2000" }],
      })
    const store = await createPostgresIngressRateLimitStore({ query })

    await expect(
      store.consume({
        key: "ingress:public:digest",
        limit: 1,
        now: 1_500,
        windowMs: 1_000,
      })
    ).resolves.toEqual({
      allowed: false,
      remaining: 0,
      resetAt: 2_000,
    })
    expect(query).toHaveBeenNthCalledWith(
      1,
      expect.stringMatching(
        /where "window_expires_at" <= \$1[\s\S]*limit 1[\s\S]*for update skip locked/
      ),
      [1_500]
    )
    expect(query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('on conflict ("key") do update'),
      ["ingress:public:digest", 1_500, 1_000]
    )
  })

  it("rejects invalid rows returned by a shared store query", async () => {
    const store = await createPostgresIngressRateLimitStore({
      query: vi
        .fn<IngressRateLimitTestQuery>()
        .mockResolvedValueOnce({ rows: [] })
        .mockResolvedValueOnce({
          rows: [{ count: 0, windowExpiresAt: "2000" }],
        }),
    })

    await expect(
      store.consume({
        key: "ingress:public:digest",
        limit: 1,
        now: 1_500,
        windowMs: 1_000,
      })
    ).rejects.toThrow("Ingress rate-limit store did not return a valid counter row.")
  })
})
