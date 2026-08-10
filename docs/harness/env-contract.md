# Environment Contract

This repository separates environment variables by ownership, not by
convenience. The goal is to make local worktrees reproducible while keeping app
configuration obvious when a developer starts working in a deployable app.

## Model

```txt
packages/*/env.ts       -> typed contracts owned by integrations/packages
apps/*/env.ts           -> app runtime contract and package contract composition
apps/*/.env.example     -> human-facing examples for values an app accepts
apps/*/.env.local       -> real local app secrets, overrides, and Vercel pulls
.env.example            -> root harness/bootstrap examples only
.env.local              -> real machine-local harness/bootstrap overrides only
.harness/*              -> generated per-worktree runtime files
```

Packages define what they need. Apps decide which packages they compose and own
the real runtime values. The harness owns values that must be unique per
worktree.

## Ownership Rules

- Keep validation close to the code that uses the variable. Package integrations
  may expose `create*Env()` helpers, and apps compose those helpers.
- Keep real app values in `apps/<app>/.env.local`, not in package directories.
- Keep root `.env.local` limited to machine bootstrap inputs such as
  `HARNESS_POSTGRES_URL` or an explicit `HARNESS_WORKSPACE` override.
  `pnpm bootstrap` creates or secures it through
  `pnpm harness bootstrap-env` without replacing existing operator values.
  `packages/harness` enforces this boundary: root `.env.local` only loads the
  configured Postgres base URL key and workspace override key. Other root keys
  are ignored and reported by `pnpm runtime:setup` and `pnpm run doctor` by
  name only.
- Keep harness-only generated values out of `.env.example` files. Service URLs,
  ports, browser profile paths, and derived workspace names come from
  `pnpm runtime:setup`.
- Values that are generated locally but provider-owned in deployment, such as
  `DATABASE_URL`, may appear in the owning app example file with clear
  deployment-focused wording.
- Keep `process.env` reads inside `env.ts` files or harness runtime parsing
  code.
- Fail loudly. Missing required variables should produce actionable validation
  errors instead of silent fallbacks.
- Treat explicit URL env vars as exact values. Do not add schemes, strip
  slashes, or otherwise normalize hand-authored URLs in application code.

## Current Value Locations

| Variable                                | Owner                  | Example location        | Notes                                                                         |
| --------------------------------------- | ---------------------- | ----------------------- | ----------------------------------------------------------------------------- |
| `HARNESS_POSTGRES_URL`                  | Root harness bootstrap | `.env.example`          | Base server URL used to derive per-worktree databases.                        |
| `HARNESS_WORKSPACE`                     | Root harness bootstrap | `.env.example`          | Optional override; otherwise derived from the worktree path.                  |
| `DEPLOYMENT_RUNTIME`                    | Deployable app         | app `.env.example`      | Selects local, self-hosted, or Vercel runtime behavior.                        |
| `HOST`                                  | API app                | `apps/api/.env.example` | Must be `0.0.0.0` for self-hosted container ingress.                           |
| `DATABASE_URL`                          | Harness or API project | `apps/api/.env.example` | Per-worktree local URL from harness; Vercel deployment URL from Neon.         |
| `BETTER_AUTH_URL`                       | Harness or API project | `apps/api/.env.example` | Derived locally from the API service URL; explicit fallback in deployment.    |
| `BETTER_AUTH_SECRET`                    | Harness or API project | `apps/api/.env.example` | Generated stable local secret; explicit in API deployment env.                |
| `CRON_SECRET`                           | API project            | `apps/api/.env.example` | Bearer secret for Vercel Cron routes. Optional locally unless testing cron.   |
| `NEXT_PUBLIC_API_URL`                   | Harness or apps        | app `.env.example`      | Explicit API origin fallback; related projects can provide deployment URLs.   |
| `NEXT_PUBLIC_APP_URL`                   | Harness or apps        | app `.env.example`      | Explicit product app origin fallback; optional for `apps/web` so marketing can deploy without a product app. |
| `NEXT_PUBLIC_WEB_URL`                   | Harness or apps        | app `.env.example`      | Explicit marketing/docs web origin fallback; related projects can provide deployment URLs. |
| `HARNESS_*_URL`, `HARNESS_*_DIRECT_URL` | Harness generated      | none                    | Canonical portless and direct service URLs.                                   |
| `PORTLESS_HTTPS`                        | Harness generated      | none                    | Authoritative local proxy mode: `0` for default HTTP, `1` for HTTPS opt-in.   |
| `NEXT_PUBLIC_POSTHOG_HOST`              | App/web apps           | app `.env.example`      | Vercel-populated PostHog host. Defaults to `https://us.posthog.com`.          |
| `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN`     | App/web apps           | app `.env.example`      | Vercel-populated public PostHog project token. Values must start with `phc_`. |
| `NEXT_PUBLIC_POSTHOG_PROXY_PATH`        | App/web apps           | app `.env.example`      | Optional reverse-proxy path for browser capture.                              |
| `LOGGER_DRAIN`                          | Server app/process     | app `.env.example`      | Optional operational logger drain. Use `fs` locally and `posthog` only when a server process should ship logs. |
| `POSTHOG_LOGS_API_KEY`                  | Server app/process     | `apps/api/.env.example` | Optional server-side PostHog project API key for Logs. Required only when `LOGGER_DRAIN=posthog`; must start with `phc_`. |
| `POSTHOG_LOGS_HOST`                     | Server app/process     | `apps/api/.env.example` | Optional explicit PostHog Logs ingest host. Defaults to `https://us.i.posthog.com`. |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID`         | App/web apps           | app `.env.example`      | Optional Google Analytics integration.                                        |
| `FLAGS_SECRET`                          | App/web/API apps       | app `.env.example`      | Shared Vercel Toolbar / Flags Explorer secret.                                |
| `EMAIL_DELIVERY_MODE`, `RESEND_API_KEY`, `RESEND_FROM` | API app | `apps/api/.env.example` | `@repo/email` validates the capture/Resend mode and provider values when sending email. API owns product delivery. |
| `BLOB_READ_WRITE_TOKEN`                 | API app                | `apps/api/.env.example` | `@repo/storage` validates this before writes.                                 |
| `STRIPE_SECRET_KEY`, `STRIPE_MCP_KEY`, `STRIPE_FIXED_MONTHLY_PRICE_ID`, `STRIPE_WEBHOOK_SECRET` | API app | `apps/api/.env.example` | `@repo/payments` validates server-side Stripe values, the fixed monthly Price, and webhook signing. |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`    | App/web apps           | app `.env.example`      | Browser-safe Stripe publishable key.                                          |
| `QUEUE_TOPIC_PREFIX`, `VERCEL_REGION`   | API app                | `apps/api/.env.example` | Optional Vercel Queues overrides for explicit hosted-queue tests.             |

Provider-backed package `.env.example` files are reference-only when they exist.
Packages own typed contracts, while app `.env.example` files document where
developers place local runtime values.

Provider-backed deployment values should match the Vercel Marketplace names in
[`vercel-marketplace.md`](./vercel-marketplace.md).

When the same provider value is needed by more than one Vercel project, prefer
provider integrations or Vercel related-project metadata over hand-copying
values. Use Shared Environment Variables only for stable hand-authored values
that really should update across projects together.

Cross-project URLs are resolved in two layers. Local harness setup writes
explicit URL values. Vercel deployments use related-project metadata when it is
available and fall back to explicit URL env vars when it is not. Application
code should not infer a sibling project URL from its own `VERCEL_URL`;
`VERCEL_URL` only describes the current deployment.

Related-project metadata is a Git deployment feature in this repository's
Vercel workflow. Direct `vercel deploy` diagnostics should provide explicit
`NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_APP_URL`, and `NEXT_PUBLIC_WEB_URL`
fallbacks for any sibling project URL that the deployable app requires.

`packages/harness` owns the command-level choice to merge generated worktree env
locally and preserve platform env on Vercel. `packages/deployment` owns URL and
related-project resolution for deployable apps. Vercel-owned hostnames such as
`VERCEL_URL` may be converted to `https://` origins there. Explicit env vars
such as `NEXT_PUBLIC_API_URL` and `BETTER_AUTH_URL` must already be valid full
URLs.

Vercel project env pulls should target the owning app directory:

```bash
pnpm vercel:env:pull:web
pnpm vercel:env:pull:api
pnpm vercel:env:pull:app
```

These write `apps/web/.env.local`, `apps/api/.env.local`, and
`apps/app/.env.local`.

## Turborepo Contract

Turborepo does not load `.env` files for tasks; the app, framework, harness, or
process environment must do that. Turborepo does need to know which variables
can affect task behavior.

- Use `globalEnv` for variables whose values should affect task hashes or that
  must be available under strict environment mode.
- Use `globalPassThroughEnv` only for values that need to be present but should
  not affect task output hashing, such as standard proxy-routing and certificate
  variables.
- Add `.env*` files to task inputs when local file changes should invalidate a
  task. Build already includes `.env*`.

This is intentionally conservative. We can make env hashing more granular later
with package-level or task-level `env` entries once the repository has more
apps and provider-specific build behavior.

## Adding A Variable

1. Decide the owner: root bootstrap, generated harness value, app value, or
   package contract.
2. Add validation to the owner `env.ts`.
3. If a package owns the contract and an app consumes it, compose that package
   contract from the app env file.
4. Add the variable to the app `.env.example` when a developer may need to
   provide it manually.
5. Add generated variables to harness runtime setup instead of hand-maintained
   examples.
6. Add the variable to `turbo.json` when task hashing or strict env availability
   requires it.
