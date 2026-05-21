# Analytics Package Rules

`packages/analytics` owns analytics environment validation and reusable
PostHog, Vercel Analytics, and Google Analytics helpers.

## Do

- Read `docs/harness/analytics.md` before changing analytics behavior.
- Keep runtime env examples in the consuming app, usually `apps/web`.
- Keep public client analytics initialized through the web app instrumentation
  boundary.
- Keep server-side capture helpers safe for short-lived processes by flushing
  or shutting down when a call path needs delivery before exit.

## Do Not

- Do not add private PostHog admin keys until there is a concrete admin API
  workflow.
- Do not introduce an Effect service while this package only owns env
  validation, SDK setup, and React/provider wiring.
- Do not log analytics tokens, event payloads with secrets, or user-sensitive
  properties.
