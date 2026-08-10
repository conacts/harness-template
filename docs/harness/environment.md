# Environment Standard

The detailed ownership model lives in
[`env-contract.md`](./env-contract.md). This file summarizes the day-to-day
rules.

Use T3 Env for typed environment variable contracts.

## Rules

- Keep each environment contract in the package or app that owns it.
- Name the contract file `env.ts`.
- Use `runtimeEnvStrict` in framework-agnostic packages so every required
  variable is explicitly destructured.
- Use the framework-specific T3 Env package when one exists. For Next.js apps,
  use `@t3-oss/env-nextjs`.
- Import the app env file from the framework config when build-time validation
  is useful.
- Keep raw `process.env` reads inside `env.ts` files, except for harness code
  that is explicitly parsing generated env files.
- `pnpm lint` enforces this with Oxlint's `node/no-process-env` rule plus
  documented infrastructure overrides.
- Prefer explicit validation and clear thrown errors over optional fallbacks.
- Keep provider-neutral public entrypoints independent of env modules. Classify
  env-owning and default-composition exports as runtime adapters, then run
  `pnpm architecture:check`; its cold-import matrix checks absent and malformed
  env without printing names paired with values.

## Current Contracts

- `packages/harness/src/runtime-env.ts` validates generated per-worktree runtime
  files before `harness exec` runs a command.
- `packages/db/src/env.ts` validates `DATABASE_URL` for Drizzle and database
  clients.
- `packages/auth/src/env.ts` validates `DATABASE_URL`, `BETTER_AUTH_SECRET`,
  and `BETTER_AUTH_URL` for Better Auth.
- `packages/ai/src/env.ts` validates optional AI mode, model profile, and
  Vercel AI Gateway model/credential configuration before package AI services
  use it.
- `packages/email/src/env.ts` validates the local-capture/Resend delivery mode
  and optional Resend sender configuration before sending email.
- `packages/storage/src/env.ts` validates optional Vercel Blob configuration
  before storage writes.
- `packages/analytics/src/env.ts` validates optional PostHog and Google
  Analytics configuration before analytics initialization.
- `packages/feature-flags/src/keys.ts` validates optional Vercel Toolbar /
  Flags Explorer configuration before enabling the toolbar or discovery
  endpoint.
- `packages/logger/src/env.ts` validates optional structured logging
  configuration before logger initialization or local filesystem drains are
  created.
- `packages/deployment/src/runtime.ts` provides the pure `DEPLOYMENT_RUNTIME`
  classifier. Each deployable app reads the variable from its own `env.ts` and
  uses that classifier for local, self-hosted, and Vercel behavior.
- `packages/deployment/src/vercel.ts` owns Vercel system-env URL resolution and
  is the only package that should coerce Vercel hostnames into HTTPS origins.
- `packages/payments/src/env.ts` validates optional Stripe API keys, the fixed
  monthly Price id, and the Stripe webhook signing secret before payment
  workflows use them.
- `packages/queues/src/env.ts` validates optional Vercel Queues configuration
  before queue publishing, polling, or callback workflows use it.
- `apps/api/src/env.ts` validates the Hono API runtime env.
  It also validates optional `BLOB_READ_WRITE_TOKEN`; local non-Vercel API runs
  without that token use a process-local in-memory Blob adapter for storage
  e2e coverage.
- `apps/app/env.ts` validates the product app runtime env and is imported by
  `apps/app/next.config.ts`.
  The app and API projects must receive the same server-only
  `INGRESS_RATE_LIMIT_IDENTITY_SECRET` so server-rendered app requests can
  preserve the platform-owned browser IP without trusting public forwarding
  headers.
- `apps/web/env.ts` validates the marketing/docs web runtime env and is imported
  by `apps/web/next.config.ts`.
- `apps/cli/src/env.ts` validates the API client and local example-materializer
  contracts. `HARNESS_REFERENCE_ORGANIZATION_PASSWORD` is an optional,
  local-only secret consumed only when the operator also passes
  `--allow-local-password`; it must never be generated into shared runtime
  files or returned in command output.

## Example Files

- `.env.example` documents machine-local root harness/bootstrap overrides only.
  Run `pnpm harness bootstrap-env` before first setup to create a private
  `.env.local` when a machine needs non-default harness values. The command
  preserves existing content by default, repairs the target to mode `0600`,
  and supports explicit replacement with `--force`.
- Root logger overrides in `.env.example` affect local agent diagnostics only.
  Root dev scripts already default to `.evlog/logs`; most developers should not
  need to set them.
- `POSTHOG_LOGS_API_KEY` and `POSTHOG_LOGS_HOST` are optional server-side
  operational log-drain values for server processes that set
  `LOGGER_DRAIN=posthog`. They are separate from product analytics
  `NEXT_PUBLIC_POSTHOG_*` values.
- Every app under `apps/*` should keep an `.env.example` file, even when that
  file only states that the app has no hand-authored variables yet. This mirrors
  the Next Forge convention that deployable apps are the obvious place to look
  for app runtime configuration.
- App `.env.example` files are the source of truth for values developers may
  place in app `.env.local` files.
- Vercel project env pulls should also target the owning app `.env.local` file,
  for example `pnpm vercel:env:pull:app` writes `apps/app/.env.local`,
  `pnpm vercel:env:pull:web` writes `apps/web/.env.local`, and
  `pnpm vercel:env:pull:api` writes `apps/api/.env.local`.
- Package-level env examples are reference-only when they exist. Packages own
  typed contracts; app examples show where runtime values belong.
- Vercel Queues values also belong to the deployable app project that consumes
  them. Do not set `QUEUE_TOPIC_PREFIX` unless producer and consumer topic
  names are intentionally changed together. Queue authentication is handled by
  the Vercel Queues SDK through Vercel OIDC, not a repo-defined API token.
- Vercel AI Gateway values belong to the deployable server app project that
  makes model calls, currently `apps/api`. `AI_GATEWAY_DEFAULT_MODEL` and
  `AI_GATEWAY_MODEL_PROFILES` are non-secret policy values. `AI_GATEWAY_API_KEY`
  and `VERCEL_OIDC_TOKEN` are credentials and must stay in local/Vercel env.
- Email delivery belongs to the API app. Development and tests default to
  process-local capture. Hosted provider delivery must set
  `EMAIL_DELIVERY_MODE=resend`, `RESEND_API_KEY`, and `RESEND_FROM`; production
  without an explicit delivery mode fails at the send boundary. A hosted
  Preview that intentionally uses provider-free capture must set
  `EMAIL_DELIVERY_MODE=capture` explicitly.
- Stripe server-side values belong to the deployable API app project. Use
  `pnpm payments:setup:stripe` to create or reuse the fixed monthly Price, then
  store `STRIPE_FIXED_MONTHLY_PRICE_ID` with the API env. Use `stripe listen`
  forwarding to get the endpoint-specific `STRIPE_WEBHOOK_SECRET` for local
  webhook verification.
- `.env.local` files are ignored at every workspace level. `.env.example` files
  are explicitly tracked.
- Harness-generated env files and `.codex/.env.local` are written atomically at
  mode `0600`; their owning harness and Codex state directories are repaired to
  mode `0700`. Do not replace these operator paths with ordinary copy/write
  calls that can expose permissive or partially written credential state.
- `HARNESS_WORKSPACE` is an explicit machine-local ownership claim, not a label
  that sibling live worktrees may share. Leave it unset for canonical-path
  identity derivation, or choose a unique value. Runtime setup fails instead of
  silently sharing service routes, databases, browser state, or direct ports.
- `HARNESS_INTERNAL_WORKSPACE_SOURCE` is an internal child-process provenance
  marker written by `pnpm harness exec`; operators should not set it. The
  harness accepts its implicit value only while the propagated workspace still
  matches the checkout's canonical implicit identity.
- If root `.env.local` is absent, `pnpm runtime:setup` uses the harness built-in
  Postgres fallback and prints an advisory warning. Machines that run Postgres
  on a different local host or port should run
  `pnpm harness bootstrap-env` and update `HARNESS_POSTGRES_URL` in the private
  root `.env.local`.
- Do not hand-maintain generated harness variables such as `DATABASE_URL`,
  `BETTER_AUTH_URL`, or service URLs in examples. They come from
  `pnpm runtime:setup`. App examples may document the generated URL shape in
  comments, but must not include a copied worktree-specific value.

## Deployment Runtime

`DEPLOYMENT_RUNTIME` separates the execution platform from the product
environment:

- unset or `local` uses generated, worktree-isolated harness resources;
- `self-hosted` uses operator-supplied URLs and services without loading
  `.harness` runtime state; and
- `vercel` uses Vercel deployment behavior.

When the variable is unset, Vercel system variables still infer `vercel` so
existing Vercel projects do not need a new setting. An explicit value wins over
inference. Unsupported values fail during environment loading.

`self-hosted` is a deployment runtime, not a request to enable Vercel providers.
It omits harness-only variables and process-local storage, but Vercel Queues,
related-project discovery, and other Vercel platform integrations stay off
unless their own future self-hosted adapter is selected. See
[`dokploy-staging.md`](./dokploy-staging.md).

The self-hosted API must also set `HOST=0.0.0.0`. Local runs continue to bind
to loopback by default; the explicit self-hosted binding makes the API reachable
through its container network without weakening the local default.

Application, API, auth, and web service URL contracts accept only `http://` or
`https://` values. Self-hosted HTTP is a deliberate LAN/VPN staging option, not
permission to infer TLS from forwarding headers. The API uses direct transport
identity in this mode; future trusted-proxy behavior requires a separate
runtime contract rather than another caller-configurable header name.

## Service URL Variables

The harness generates both canonical portless URLs and stable, atomically
leased direct loopback URLs:

- `HARNESS_APP_URL` and `HARNESS_API_URL` are the canonical product application
  service URLs.
- `HARNESS_WEB_URL` is the canonical marketing/docs web service URL.
- `HARNESS_EMAIL_URL` and `HARNESS_STUDIO_URL` are canonical local tooling URLs.
  `HARNESS_STUDIO_URL` is a portless launcher that redirects to the hosted
  Drizzle Studio UI in `HARNESS_STUDIO_DRIZZLE_URL`.
- `HARNESS_APP_DIRECT_URL`, `HARNESS_API_DIRECT_URL`, `HARNESS_WEB_DIRECT_URL`,
  `HARNESS_EMAIL_DIRECT_URL`, and `HARNESS_STUDIO_DIRECT_URL` point at direct
  `127.0.0.1:<port>` fallback targets.
- `HARNESS_STUDIO_BRIDGE_DIRECT_URL` and `HARNESS_STUDIO_BRIDGE_PORT` identify
  the local Drizzle bridge process that the hosted Studio UI talks to. The
  bridge is a diagnostic target; its `/` route returns Drizzle's own `404`.
- `HARNESS_APP_SERVICE_NAME`, `HARNESS_API_SERVICE_NAME`, `HARNESS_WEB_SERVICE_NAME`,
  `HARNESS_EMAIL_SERVICE_NAME`, and `HARNESS_STUDIO_SERVICE_NAME` are the
  portless route names without the `.localhost` suffix.
- `HARNESS_PORTLESS_PROXY_PORT` is the worktree-specific, atomically leased
  proxy port included in every canonical service URL. It is selected from
  the `portless.proxyPort`/`portless.portRange` range in `harness.config.ts`;
  do not hand-author it.
- `PORTLESS_HTTPS` is the generated, authoritative Portless mode: `0` for the
  default HTTP contract and `1` for a global `portless.protocol: "https"`
  opt-in. Harness commands reassert it so persisted proxy state cannot select a
  different scheme.
- `PORTLESS_STATE_DIR` is the private, worktree-scoped Portless route, lock,
  and proxy-state directory. HTTPS mode also stores its certificate material
  there. It is generated alongside the proxy port and must be supplied to every
  Portless command.

Direct service, Studio bridge, and Portless proxy ports are selected from the ranges in
`harness.config.ts`, then persisted in the private worktree resource lease.
They are not environment overrides. Change a configured range only as a
deliberate migration; an existing lease outside the new range fails loudly.

Application code should prefer canonical URLs. Direct URLs are useful for
diagnostics and `pnpm dev:direct`, but they should not become browser, auth, or
cookie defaults. `pnpm dev` and `pnpm dev:services` both target the canonical
portless URL path.

## Adding Variables

When adding a variable:

1. Add it to the owning `env.ts` schema.
2. Add it to `runtimeEnvStrict` or `runtimeEnv`.
3. Update the harness runtime generation if the value must be derived per
   worktree.
4. Add a focused test when the variable affects resource isolation or command
   execution.
5. Re-run `pnpm architecture:check` when an `env.ts` becomes reachable from a
   package export; a runtime-free export must not acquire that edge.
