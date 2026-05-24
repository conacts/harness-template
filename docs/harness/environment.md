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
- `packages/email/src/env.ts` validates optional Resend sender configuration
  before sending email.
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
- `packages/deployment/src/vercel.ts` owns Vercel system-env URL resolution and
  is the only package that should coerce Vercel hostnames into HTTPS origins.
- `packages/payments/src/env.ts` validates optional Stripe configuration before
  payment workflows use it.
- `packages/queues/src/env.ts` validates optional Vercel Queues configuration
  before queue publishing, polling, or callback workflows use it.
- `apps/api/src/env.ts` validates the Hono API runtime env.
- `apps/ai/.flue/env.ts` validates AI app runtime policy values from Flue's
  trusted env object before agent handlers use them.
- `apps/web/env.ts` validates the web app runtime env and is imported by
  `apps/web/next.config.ts`.

## Example Files

- `.env.example` documents machine-local root harness/bootstrap overrides only.
  Copy it to `.env.local` before first setup when a machine needs non-default
  harness values.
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
  for example `pnpm vercel:env:pull:web` writes `apps/web/.env.local` and
  `pnpm vercel:env:pull:api` writes `apps/api/.env.local`.
- Package-level env examples are reference-only when they exist. Packages own
  typed contracts; app examples show where runtime values belong.
- Vercel Queues values also belong to the deployable app project that consumes
  them. Do not set `QUEUE_TOPIC_PREFIX` unless producer and consumer topic
  names are intentionally changed together. Queue authentication is handled by
  the Vercel Queues SDK through Vercel OIDC, not a repo-defined API token.
- Vercel AI Gateway values belong to the deployable server app projects that
  make model calls, currently `apps/api` and `apps/ai`.
  `AI_GATEWAY_DEFAULT_MODEL` and `AI_GATEWAY_MODEL_PROFILES` are non-secret
  policy values. `AI_GATEWAY_API_KEY` and `VERCEL_OIDC_TOKEN` are credentials
  and must stay in local/deployment env.
- Agent runtime dispatch values belong to both `apps/api` and `apps/ai`.
  `AGENT_RUNTIME_URL` points the API at the private AI runtime service.
  `AGENT_RUNTIME_SERVICE_TOKEN` must be the same secret in both apps. `apps/ai`
  also uses `DATABASE_URL` because it executes durable runs through
  `packages/agents`.
- `.env.local` files are ignored at every workspace level. `.env.example` files
  are explicitly tracked.
- If root `.env.local` is absent, `pnpm runtime:setup` uses the harness built-in
  Postgres fallback and prints an advisory warning. Machines that run Postgres
  on a different local host or port should copy `.env.example` to `.env.local`
  and update `HARNESS_POSTGRES_URL`.
- Do not hand-maintain generated harness variables such as `DATABASE_URL`,
  `BETTER_AUTH_URL`, or service URLs in examples. They come from
  `pnpm runtime:setup`.

## Service URL Variables

The harness generates both canonical portless URLs and deterministic direct
loopback URLs:

- `HARNESS_APP_URL` and `HARNESS_API_URL` are the canonical application service
  URLs.
- `HARNESS_AI_URL` is the canonical AI app URL.
- `AGENT_RUNTIME_URL` is the internal agent runtime dispatch URL. Local harness
  setup derives it from `HARNESS_AI_URL`; deployments should set it to the
  private `apps/ai` service URL.
- `AGENT_RUNTIME_SERVICE_TOKEN` is the shared internal API-to-AI runtime bearer
  token. Local harness setup derives a per-worktree value; deployments must set
  the same secret in `apps/api` and `apps/ai`.
- `HARNESS_EMAIL_URL` and `HARNESS_STUDIO_URL` are canonical local tooling URLs.
- `HARNESS_APP_DIRECT_URL`, `HARNESS_API_DIRECT_URL`,
  `HARNESS_AI_DIRECT_URL`, `HARNESS_EMAIL_DIRECT_URL`, and
  `HARNESS_STUDIO_DIRECT_URL` point at direct `127.0.0.1:<port>` fallback
  targets.
- `HARNESS_APP_SERVICE_NAME`, `HARNESS_API_SERVICE_NAME`,
  `HARNESS_AI_SERVICE_NAME`, `HARNESS_EMAIL_SERVICE_NAME`, and
  `HARNESS_STUDIO_SERVICE_NAME` are the portless route names without the
  `.localhost` suffix.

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
