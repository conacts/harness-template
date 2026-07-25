import { isIP } from "node:net"

import {
  getVerifiedTrustedIngressClientIp,
  trustedIngressClientIpHeader,
  trustedIngressIssuedAtHeader,
  trustedIngressSignatureHeader,
} from "@repo/auth/trusted-ingress"
import type { Context, MiddlewareHandler } from "hono"

import { ApiError, createApiErrorBody } from "../errors.js"

/**
 * The ingress policy is intentionally separate from the backing provider. A
 * hosted deployment must supply an atomic, shared store; the in-memory store
 * is useful only for local development and deterministic tests.
 */
export type IngressRouteClass =
  | "liveness"
  | "public"
  | "session"
  | "api_key"
  | "webhook"
  | "cron"
  | "internal"

export type IngressRateLimitPolicy = {
  readonly routeClass: IngressRouteClass
  readonly max: number
  readonly windowMs: number
  /** Better Auth owns delegated routes; liveness bypasses external dependencies. */
  readonly enforcement: "bypass" | "delegated" | "enforce"
}

export type IngressRateLimitConsumeInput = {
  readonly key: string
  readonly limit: number
  readonly now: number
  readonly windowMs: number
}

export type IngressRateLimitResult = {
  readonly allowed: boolean
  readonly remaining: number
  readonly resetAt: number
}

/** A provider implementation must make consume atomic across API instances. */
export type IngressRateLimitStore = {
  consume(input: IngressRateLimitConsumeInput): Promise<IngressRateLimitResult>
}

export type IngressRateLimitOptions = {
  readonly clock?: () => number
  readonly policies?: Partial<Record<IngressRouteClass, IngressRateLimitPolicy>>
  readonly store: IngressRateLimitStore
  readonly trustedIdentitySecret?: string
}

type IngressRateLimitDatabaseRow = {
  readonly count: number
  readonly windowExpiresAt: number | string
}

type IngressRateLimitQuery = (
  text: string,
  values: readonly unknown[]
) => Promise<{ readonly rows: readonly IngressRateLimitDatabaseRow[] }>

const minute = 60_000

export const ingressRateLimitPolicies: Record<IngressRouteClass, IngressRateLimitPolicy> = {
  // Process liveness must not depend on Postgres or another external limiter.
  liveness: { enforcement: "bypass", max: 0, routeClass: "liveness", windowMs: minute },
  // Load-balancer and OpenAPI probes are public, but are still bounded per client IP.
  public: { enforcement: "enforce", max: 120, routeClass: "public", windowMs: minute },
  session: { enforcement: "enforce", max: 100, routeClass: "session", windowMs: minute },
  api_key: { enforcement: "enforce", max: 600, routeClass: "api_key", windowMs: minute },
  webhook: { enforcement: "enforce", max: 120, routeClass: "webhook", windowMs: minute },
  cron: { enforcement: "enforce", max: 60, routeClass: "cron", windowMs: minute },
  // Unknown/internal paths are not allowed an unlimited path around the ingress boundary.
  internal: { enforcement: "enforce", max: 60, routeClass: "internal", windowMs: minute },
}

export function classifyIngressRoute(pathname: string): IngressRouteClass {
  if (pathname === "/health") {
    return "liveness"
  }
  if (pathname === "/ready" || pathname === "/openapi.json") {
    return "public"
  }
  if (pathname === "/api/auth" || pathname.startsWith("/api/auth/")) {
    return "session"
  }
  if (pathname === "/webhooks" || pathname.startsWith("/webhooks/")) {
    return "webhook"
  }
  if (pathname === "/api/cron" || pathname.startsWith("/api/cron/")) {
    return "cron"
  }
  if (
    [
      "/workspaces",
      "/documents",
      "/evidence",
      "/exports",
      "/agents",
      "/ai",
      "/chats",
      "/connectors",
      "/payments",
      "/dashboard",
    ].some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  ) {
    return "api_key"
  }
  if (
    pathname === "/identity" ||
    pathname.startsWith("/identity/") ||
    pathname === "/api-keys" ||
    pathname.startsWith("/api-keys/")
  ) {
    return "session"
  }

  return "internal"
}

export function createIngressRateLimitMiddleware(
  options: IngressRateLimitOptions
): MiddlewareHandler {
  const clock = options.clock ?? Date.now
  const policies = { ...ingressRateLimitPolicies, ...options.policies }

  return async (c, next) => {
    const pathname = new URL(c.req.url).pathname
    const policy = policies[classifyIngressRoute(pathname)]

    // Better Auth owns the same concern for its mounted endpoint. Keeping it
    // delegated avoids different counters or recovery behavior for auth flows.
    // Process liveness also stays independent from external infrastructure.
    if (
      policy.enforcement === "bypass" ||
      policy.enforcement === "delegated" ||
      pathname === "/api/auth" ||
      pathname.startsWith("/api/auth/")
    ) {
      await next()
      return
    }

    const now = clock()
    let result: IngressRateLimitResult

    try {
      result = await options.store.consume({
        key: await createIngressRateLimitKey(
          c,
          policy.routeClass,
          now,
          options.trustedIdentitySecret
        ),
        limit: policy.max,
        now,
        windowMs: policy.windowMs,
      })
    } catch {
      throw new ApiError(
        503,
        "INGRESS_RATE_LIMIT_UNAVAILABLE",
        "Request rate limiting is temporarily unavailable."
      )
    }

    if (!result.allowed) {
      const response = c.json(
        createApiErrorBody("RATE_LIMITED", "Too many requests. Please retry later."),
        429
      )

      setRateLimitHeaders(response.headers, policy, result, now)
      return response
    }

    await next()
    setRateLimitHeaders(c.res.headers, policy, result, now)
  }
}

/**
 * Keeps credentials out of rate-limit providers, logs, and diagnostics. The
 * provider receives only a one-way digest with the route class namespace.
 */
async function createIngressRateLimitKey(
  c: Pick<Context, "req">,
  routeClass: IngressRouteClass,
  now: number,
  trustedIdentitySecret?: string
): Promise<string> {
  const identity = getIngressIdentity(c, now, trustedIdentitySecret)

  return `ingress:${routeClass}:${await sha256(identity)}`
}

function getIngressIdentity(
  c: Pick<Context, "req">,
  now: number,
  trustedIdentitySecret?: string
): string {
  const signedClientIp = trustedIdentitySecret
    ? getVerifiedTrustedIngressClientIp(
        {
          get: (name) => c.req.header(name) ?? null,
        },
        {
          now,
          secret: trustedIdentitySecret,
        }
      )
    : undefined

  return `ip:${signedClientIp ?? getTrustedClientIp(c.req.header("x-vercel-forwarded-for"))}`
}

/**
 * Better Auth owns `/api/auth/*` rate limiting, so give its handler the same
 * verified browser identity used by the application limiter. Unverified
 * internal headers are stripped and can never replace the platform IP.
 */
export function createTrustedIngressRequest(
  request: Request,
  options: {
    readonly now?: number
    readonly secret?: string
  }
): Request {
  const headers = new Headers(request.headers)
  const clientIp = options.secret
    ? getVerifiedTrustedIngressClientIp(headers, {
        now: options.now,
        secret: options.secret,
      })
    : undefined

  headers.delete(trustedIngressClientIpHeader)
  headers.delete(trustedIngressIssuedAtHeader)
  headers.delete(trustedIngressSignatureHeader)

  if (clientIp) {
    headers.set("x-vercel-forwarded-for", clientIp)
  }

  const body = request.method === "GET" || request.method === "HEAD" ? undefined : request.body

  return new Request(request.url, {
    body,
    headers,
    method: request.method,
    signal: request.signal,
    ...(body ? { duplex: "half" as const } : {}),
  })
}

function getTrustedClientIp(forwardedFor: string | undefined): string {
  const candidate = forwardedFor?.trim()

  // Vercel overwrites this header with one client IP. Reject forwarded chains
  // and malformed values rather than allowing caller-selected bucket strings.
  return candidate && !candidate.includes(",") && isIP(candidate) !== 0 ? candidate : "unknown"
}

async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value)
  const digest = await crypto.subtle.digest("SHA-256", bytes)

  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("")
}

function setRateLimitHeaders(
  headers: Headers,
  policy: IngressRateLimitPolicy,
  result: IngressRateLimitResult,
  now: number
) {
  headers.set("RateLimit-Limit", String(policy.max))
  headers.set("RateLimit-Remaining", String(Math.max(0, result.remaining)))
  headers.set("RateLimit-Reset", String(Math.max(0, Math.ceil((result.resetAt - now) / 1000))))
  if (!result.allowed) {
    headers.set("Retry-After", String(Math.max(1, Math.ceil((result.resetAt - now) / 1000))))
    headers.set("Cache-Control", "no-store")
  }
}

export function createMemoryIngressRateLimitStore(): IngressRateLimitStore {
  const windows = new Map<string, { count: number; resetAt: number }>()

  return {
    async consume({ key, limit, now, windowMs }) {
      for (const [storedKey, window] of windows) {
        if (storedKey !== key && window.resetAt <= now) {
          windows.delete(storedKey)
          break
        }
      }

      const current = windows.get(key)
      const window =
        !current || current.resetAt <= now ? { count: 0, resetAt: now + windowMs } : current
      window.count += 1
      windows.set(key, window)

      return {
        allowed: window.count <= limit,
        remaining: Math.max(0, limit - window.count),
        resetAt: window.resetAt,
      }
    },
  }
}

/**
 * Uses one atomic PostgreSQL upsert per request so all API instances share
 * fixed-window counters. A separate bounded statement first reclaims one
 * expired bucket through the expiry index. Keeping cleanup in its own
 * autocommit statement prevents concurrent buckets from taking opposing row
 * locks while preserving traffic-proportional reclamation.
 */
export async function createPostgresIngressRateLimitStore(options?: {
  readonly query?: IngressRateLimitQuery
}): Promise<IngressRateLimitStore> {
  const query = options?.query ?? (await createDefaultIngressRateLimitQuery())

  return {
    async consume({ key, limit, now, windowMs }) {
      await query(
        `
          delete from "ingress_rate_limit"
          where "key" in (
            select "key"
            from "ingress_rate_limit"
            where "window_expires_at" <= $1
            order by "window_expires_at", "key"
            limit 1
            for update skip locked
          )
        `,
        [now]
      )
      const result = await query(
        `
          insert into "ingress_rate_limit" (
            "key",
            "count",
            "window_started_at",
            "window_expires_at"
          )
          values ($1, 1, $2::bigint, $2::bigint + $3::bigint)
          on conflict ("key") do update set
            "count" = case
              when "ingress_rate_limit"."window_expires_at" <= $2::bigint then 1
              else "ingress_rate_limit"."count" + 1
            end,
            "window_started_at" = case
              when "ingress_rate_limit"."window_expires_at" <= $2::bigint then $2::bigint
              else "ingress_rate_limit"."window_started_at"
            end,
            "window_expires_at" = case
              when "ingress_rate_limit"."window_expires_at" <= $2::bigint
                then $2::bigint + $3::bigint
              else "ingress_rate_limit"."window_expires_at"
            end
          returning "count", "window_expires_at" as "windowExpiresAt"
        `,
        [key, now, windowMs]
      )
      const row = result.rows[0]
      const windowExpiresAt = Number(row?.windowExpiresAt)

      if (
        !row ||
        !Number.isSafeInteger(row.count) ||
        row.count < 1 ||
        !Number.isSafeInteger(windowExpiresAt) ||
        windowExpiresAt <= now
      ) {
        throw new Error("Ingress rate-limit store did not return a valid counter row.")
      }

      return {
        allowed: row.count <= limit,
        remaining: Math.max(0, limit - row.count),
        resetAt: windowExpiresAt,
      }
    },
  }
}

async function createDefaultIngressRateLimitQuery(): Promise<IngressRateLimitQuery> {
  const { pool } = await import("@repo/db/client")

  return async (text, values) => pool.query<IngressRateLimitDatabaseRow>(text, [...values])
}
