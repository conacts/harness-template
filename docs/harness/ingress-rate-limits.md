# Ingress Rate Limits

`packages/api` enforces the shared ingress policy before authentication handlers
and route-side effects. The limiter is provider-neutral: deployments must supply
an atomic, shared `IngressRateLimitStore`; the built-in memory store is for local
development and tests only and is not a distributed production provider.

| Route class | Current paths | Identity | Policy |
| --- | --- | --- | --- |
| public | `/health`, `/ready`, `/openapi.json` | trusted platform client IP | 120/min |
| session | `/api/auth/*`, `/identity/*`, `/api-keys/*` | hashed session cookie or client IP | 100/min; Better Auth owns `/api/auth/*` |
| API key | product-data routes such as `/documents/*` | trusted platform client IP | 600/min |
| webhook | `/webhooks/*` | provider route namespace | 120/min |
| cron | `/api/cron/*` | cron route namespace | 60/min |
| internal | unmatched/future internal paths | internal route namespace | 60/min |

The current app delegates `/api/auth/*` to Better Auth because its
database-backed rate limiter already protects the auth surface. Do not stack a
second limiter in front of that mount unless the behavior and recovery semantics
are explicitly reconciled with Better Auth.

Rate-limit provider keys are SHA-256 digests namespaced by route class. API key
headers are deliberately not used for pre-auth buckets: unverified key values
would let a probing caller create an unbounded number of buckets. Never send raw
API keys, session cookies, cron secrets, signatures, or webhook payloads to a
rate-limit provider, logs, audit records, or error responses.
Denied requests return `429 RATE_LIMITED`, standard `RateLimit-*` headers, and
`Retry-After`; handlers must not run.

`apps/api` fails startup in production/deployment mode unless its caller injects
an atomic shared store. It must never silently use the in-memory test store in a
multi-instance runtime.
