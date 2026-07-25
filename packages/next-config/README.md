# `@repo/next-config`

Shared Next.js configuration for applications in this repository.

This package follows the Next Forge pattern: it owns baseline Next.js defaults,
while each app composes app-specific integrations in its local `next.config.ts`.

Keep provider-specific logic in the provider package when possible. For example,
PostHog rewrite targets live in `@repo/analytics/next-config`; Next apps pass
those rewrites into `createNextConfig`. Feature flag toolbar rewrites live in
`@repo/feature-flags/lib/toolbar` and are composed by the app that exposes
Flags Explorer.

`createNextConfig` also accepts an explicit `standalone` option for
self-hosted container builds. The option enables Next.js standalone output and
sets the monorepo tracing root. App-local configs opt into it only when
`DEPLOYMENT_RUNTIME=self-hosted`; Vercel and local builds retain their existing
output shape.

The package also exports the browser-security baseline used by Next proxies:
nonce-based CSP construction, narrowly scoped analytics origins, standard
browser headers, and bounded request-id validation. Apps must apply the CSP to
both the proxied request (so Next can nonce its runtime scripts) and response.
Production policies must not add `unsafe-inline` to `script-src`, wildcard
sources, or broad third-party allowlists. The baseline intentionally permits
inline style attributes because shared UI primitives use runtime CSS variables.
When `hasVercelToolbar` is enabled, the policy also adds Vercel's documented
toolbar origins and its required inline-style exception; apps must gate that
option on a validated `FLAGS_SECRET`.
