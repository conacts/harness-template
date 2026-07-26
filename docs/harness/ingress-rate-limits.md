# Ingress Rate Limits

`packages/api` enforces the shared ingress policy before authentication handlers
and route-side effects. The limiter is provider-neutral: deployments must supply
an atomic, shared `IngressRateLimitStore`. `apps/api` uses the PostgreSQL store
backed by the dedicated `ingress_rate_limit` table in production and Vercel; the
built-in memory store is for local development and tests only.

| Route class | Current paths | Identity | Policy |
| --- | --- | --- | --- |
| liveness | `/health` | none | application limiter bypassed |
| public | `/ready`, `/openapi.json` | trusted client IP | 120/min |
| session | `/api/auth/*`, `/identity/*`, `/api-keys/*` | trusted client IP | 100/min; Better Auth owns `/api/auth/*` |
| API key | product-data routes such as `/documents/*` | trusted client IP | 600/min |
| webhook | `/webhooks/*` | trusted client IP | 120/min |
| cron | `/api/cron/*` | trusted client IP | 60/min |
| internal | unmatched/future internal paths | trusted client IP | 60/min |

The current app delegates `/api/auth/*` to Better Auth because its
database-backed rate limiter already protects the auth surface. Do not stack a
second limiter in front of that mount unless the behavior and recovery semantics
are explicitly reconciled with Better Auth.

Rate-limit provider keys are SHA-256 digests namespaced by route class. API key
headers and session cookies are deliberately not used for pre-auth buckets:
unverified values would let a probing caller create an unbounded number of
buckets. Webhook and cron requests also use the trusted platform client IP so
invalid unauthenticated requests cannot spend one global bucket shared with the
trusted provider. Never send raw API keys, session cookies, cron secrets,
signatures, or webhook payloads to a rate-limit provider, logs, audit records, or
error responses.

`apps/api` establishes the client identity once at the process edge. It strips
`Forwarded`, every `X-Forwarded-*` header, Vercel's platform header, common
real-IP headers, and repository internal identity headers before Hono runs.
Vercel mode accepts one valid IP from the platform-overwritten
`x-vercel-forwarded-for` header. Direct self-hosted and local modes ignore it
and use the Nitro/srvx transport peer. Missing, malformed, and forwarded-chain
values share the normalized `0.0.0.0` fallback bucket instead of becoming
caller-selected identities.

The process writes only the normalized result to
`x-harness-trusted-client-ip`. Hono ingress limiting and Better Auth both read
that value, so they cannot disagree about which identity was trusted. The
header is internal process state, not a deploy-time proxy-header setting.

The product app preserves that browser identity across its server-side API
calls with the server-only `INGRESS_RATE_LIMIT_IDENTITY_SECRET`. It signs the
single platform-owned browser IP, an issuance timestamp, and a versioned
payload into dedicated internal headers. The API process edge accepts the
browser IP only when the HMAC is valid and fresh, then strips the signed
payload before Hono and Better Auth. Otherwise it retains the runtime-resolved
transport or platform identity. This keeps
unrelated browsers behind one app-server egress address in separate buckets
on Vercel without trusting caller-selected forwarding headers. Direct
self-hosted app-to-API requests deliberately share the app container's peer
bucket until a separate trusted-proxy contract exists. Configure the same
random secret in the app and API deployment projects, rotate both together,
and never expose it through `NEXT_PUBLIC_*`, logs, responses, or browser code.
Local runtime setup derives an isolated value per worktree.

Denied requests return `429 RATE_LIMITED`, standard `RateLimit-*` headers, and
`Retry-After`; `RateLimit-Reset` and `Retry-After` are delay seconds, not epoch
timestamps. Handlers must not run. The generated OpenAPI document adds this
response and the recovery headers to every application-limited operation.

Request logging wraps the limiter so denied requests and shared-store failures
remain visible without logging credentials or raw provider data. Store failures
fail closed as a sanitized `503 INGRESS_RATE_LIMIT_UNAVAILABLE` response.
`/health` is the deliberate exception: process liveness never calls the
external store. `/ready` remains limited and dependency-aware.

Each persistent bucket stores its explicit window expiry. The PostgreSQL store
uses the indexed expiry column to reclaim one stale bucket in a bounded
autocommit statement before every atomic counter upsert. Cleanup selects with
`FOR UPDATE SKIP LOCKED`, so concurrent requests do not wait on the same stale
row, and it commits before the counter statement can lock another bucket. This
traffic-driven cleanup keeps deletion work predictable while ensuring ongoing
unique-client traffic cannot leave expired rows accumulating without bound.
Keep the expiry index, separate cleanup statement, and atomic upsert together
when changing the store.

`apps/api` fails startup in production/deployment mode unless its caller injects
an atomic shared store. Its normal production composition injects the PostgreSQL
store; it must never silently use the in-memory test store in a multi-instance
runtime. Apply the migrations that create `ingress_rate_limit` and its indexed
expiry column before routing traffic to a deployment containing this
middleware.
