# Ingress Rate Limits

`packages/api` enforces the shared ingress policy before authentication handlers
and route-side effects. The limiter is provider-neutral: deployments must supply
an atomic, shared `IngressRateLimitStore`. `apps/api` uses the PostgreSQL store
backed by the dedicated `ingress_rate_limit` table in production and Vercel; the
built-in memory store is for local development and tests only.

| Route class | Current paths | Identity | Policy |
| --- | --- | --- | --- |
| public | `/health`, `/ready`, `/openapi.json` | trusted platform client IP | 120/min |
| session | `/api/auth/*`, `/identity/*`, `/api-keys/*` | trusted platform client IP | 100/min; Better Auth owns `/api/auth/*` |
| API key | product-data routes such as `/documents/*` | trusted platform client IP | 600/min |
| webhook | `/webhooks/*` | trusted platform client IP | 120/min |
| cron | `/api/cron/*` | trusted platform client IP | 60/min |
| internal | unmatched/future internal paths | internal route namespace | 60/min |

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
Denied requests return `429 RATE_LIMITED`, standard `RateLimit-*` headers, and
`Retry-After`; handlers must not run.

`apps/api` fails startup in production/deployment mode unless its caller injects
an atomic shared store. Its normal production composition injects the PostgreSQL
store; it must never silently use the in-memory test store in a multi-instance
runtime.
