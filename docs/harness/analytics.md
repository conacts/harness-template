# Analytics

The analytics package follows the Next Forge pattern while keeping env contracts
in `env.ts`.

Analytics is for product usage signals. Structured operational logs belong in
`packages/logger`; durable lifecycle history belongs in `packages/audit`.
PostHog can receive both product analytics and operational logs, but this repo
keeps those contracts separate.

## Package

- `@repo/analytics` exports the browser PostHog singleton as `analytics`.
- `@repo/analytics/instrumentation-client` initializes PostHog from
  `apps/app/instrumentation-client.ts` and `apps/web/instrumentation-client.ts`.
- `@repo/analytics/provider` accepts the consuming app's typed deployment
  runtime, wraps Vercel deployments with Vercel Web Analytics, and keeps
  optional Google Analytics configuration independent.
- `@repo/analytics/server` exports the optional PostHog Node client for
  server-side event capture.
- `@repo/analytics/next-config` exports PostHog rewrite helpers for app-local
  reverse proxies.
- `@repo/feature-flags/adapters/posthog` is the explicit server decisioning
  boundary that composes the optional Node client into repository flags. The
  providerless feature-flag factory does not import analytics or validate
  PostHog environment.

## Env

PostHog and Google Analytics are optional. If
`NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` is not set, client and server PostHog
initialization are skipped.
When a configured browser client fails to load, the instrumentation boundary
schedules one delayed retry and then stops instead of retrying indefinitely.

Vercel Web Analytics is enabled only when the consuming app resolves its
deployment runtime to `vercel`. Local and self-hosted app composition omits the
Vercel component and therefore does not advertise `/_vercel/insights`.
Google Analytics and PostHog remain controlled by their existing independent
configuration.

The deployable app that captures browser events owns the runtime values. Put
local values in `apps/app/.env.local` or `apps/web/.env.local`, using the
matching app `.env.example` as the human-facing example.
`packages/analytics/.env.example` is reference-only because the package owns
validation, not deployment/runtime configuration.

Vercel's PostHog integration populates these public variables:

```env
NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN=phc_*****
NEXT_PUBLIC_POSTHOG_HOST=https://us.posthog.com
```

`NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN` is validated as a PostHog project token and
must start with `phc_`.

The package also accepts advanced optional overrides:

```env
NEXT_PUBLIC_POSTHOG_PROXY_PATH=/ingest
NEXT_PUBLIC_GA_MEASUREMENT_ID=
```

The Next.js apps use `/ingest` as a PostHog reverse proxy path. The client SDK
sends browser traffic to that relative path, and each app `next.config.ts`
rewrites it to the ingest and asset hosts derived from `NEXT_PUBLIC_POSTHOG_HOST`.
`https://us.posthog.com` maps to `https://us.i.posthog.com` and
`https://us-assets.i.posthog.com`; `https://eu.posthog.com` maps to the EU
ingest and asset hosts. Self-hosted PostHog origins are used directly for
ingest and assets. The client SDK uses `NEXT_PUBLIC_POSTHOG_HOST` as the
PostHog UI host.

Server-side analytics treats `NEXT_PUBLIC_POSTHOG_HOST` as the PostHog UI host
and passes the derived ingest host to `posthog-node`. It configures `flushAt: 1`
and `flushInterval: 0` so short-lived server processes do not leave events
batched in memory. Always call `await analytics?.shutdown()` after server-side
capture work that must be flushed before process exit.

Do not add a private PostHog admin API key until the API app has a concrete
PostHog admin API workflow. Normal capture only needs the project token.

Operational logging uses `POSTHOG_LOGS_API_KEY` and `POSTHOG_LOGS_HOST` through
`packages/logger`. Do not read those variables in `packages/analytics`, and do
not use `NEXT_PUBLIC_POSTHOG_*` values as logger drain configuration.

## Disabled Client Graph Measurement

HAR-132 measured production builds on Node `v24.15.0` and Next.js `16.2.12`
with no PostHog token. These are whole generated-chunk measurements, not
attributed SDK sizes; each chunk contains other compiled code.

| App | Static-import baseline raw / gzip | Lazy initial chunk raw / gzip | Deferred SDK chunk raw / gzip |
| --- | --- | --- | --- |
| Product app | 452,276 / 143,721 bytes | 229,465 / 71,790 bytes | 222,745 / 72,315 bytes |
| Marketing web | 736,304 / 207,532 bytes | 512,808 / 135,540 bytes | 222,745 / 72,315 bytes |

Splitting the module changed the initial chunks by 222,811 raw / 71,931 gzip
bytes for the product app and 223,496 raw / 71,992 gzip bytes for the marketing
web app. Do not interpret those differences as isolated `posthog-js` package
weight. A provider-absent production browser smoke confirmed that the deferred
SDK chunk and `/ingest` were not requested; configured deployments still retain
the deferred payload.
