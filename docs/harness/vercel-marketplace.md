# Vercel Marketplace Integration Map

The deployment target for this template is a Vercel project with Marketplace
resources connected to the project. Provider integrations should populate their
own environment variables in Vercel; this repository should consume those names
directly instead of introducing repo-specific aliases.

Local worktree development is still harness-owned. `pnpm runtime:setup` generates local
resource variables such as `DATABASE_URL` from machine-local bootstrap inputs.
Vercel deployment uses the Marketplace-provisioned values.

## Provisioned Resources

| Capability          | Provider    | Vercel integration    | Variables this repo should consume                                                                    | App env owner          | Package owner                  | Notes                                                                                                                                                                           |
| ------------------- | ----------- | --------------------- | ----------------------------------------------------------------------------------------------------- | ---------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Postgres            | Neon        | `neon`                | `DATABASE_URL`                                                                                        | `apps/api`             | `packages/db`, `packages/auth` | Build against `DATABASE_URL`. Neon can also expose direct/unpooled and granular `PG*` variables, but those are optional provider extras unless a package explicitly needs them. |
| Blob storage        | Vercel Blob | Vercel Storage / Blob | `BLOB_READ_WRITE_TOKEN`                                                                               | `apps/api`             | `packages/storage`             | Vercel Blob SDKs default to this token name when the store is connected to the project.                                                                                         |
| Email               | Resend      | `resend`              | `RESEND_API_KEY`; manual `EMAIL_DELIVERY_MODE`, `RESEND_FROM`                                         | `apps/api`             | `packages/email`               | The Marketplace integration creates the API key. The app explicitly selects provider delivery and supplies a verified sender address.                                          |
| Analytics           | PostHog     | `posthog`             | `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN`, `NEXT_PUBLIC_POSTHOG_HOST`                                       | `apps/app`, `apps/web` | `packages/analytics`           | These are Vercel-populated public variables. `NEXT_PUBLIC_POSTHOG_PROXY_PATH` remains an optional repo-owned override.                                                          |
| Operational logs    | PostHog Logs | manual env            | `LOGGER_DRAIN=posthog`, `POSTHOG_LOGS_API_KEY`, `POSTHOG_LOGS_HOST`                                  | `apps/api`             | `packages/logger`              | Server-side operational logs. Keep separate from analytics variables; `POSTHOG_LOGS_API_KEY` should start with `phc_`.                                                         |
| Feature flags       | Vercel      | Vercel Toolbar / Flags Explorer | `FLAGS_SECRET`                                                                                        | `apps/app`, `apps/web`, `apps/api` | `packages/feature-flags`       | Hand-authored shared secret for Vercel Toolbar and Flags Explorer. Generate with `node -e "console.log(crypto.randomBytes(32).toString('base64url'))"`.                         |
| Payments            | Stripe      | `stripe`              | `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_MCP_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_FIXED_MONTHLY_PRICE_ID`, `STRIPE_WEBHOOK_SECRET` | `apps/app`, `apps/web`, `apps/api` | `packages/payments`            | Browser publishable keys belong in `apps/app` or `apps/web`; server-side Stripe keys, the fixed monthly Price id, and webhook signing secrets belong in `apps/api`.            |

Vercel Queues is a platform runtime, not a Marketplace integration. The API
project owns queue publishing and consumers through `packages/queues` and
`apps/api/vercel.json`. Do not add a queue API token; the SDK uses Vercel OIDC.

## Vercel Project Shape

This repository is a Turborepo. Vercel projects should be linked from each
deployable app directory, not from the repository root. For the product app,
the Vercel project root directory should be `apps/app`; for the marketing web
app, it should be `apps/web`; for the API project, it should be `apps/api`.
Source files outside the root directory must remain available so workspace
packages can be built.

Vercel can infer the correct Turbo filter from the project root directory, so
each project can use the standard Turborepo build command:

```bash
turbo build
```

Additional deployable apps should get their own Vercel projects and repeat this
pattern from their app directory.

## CLI Setup Shape

For a linked Vercel project, the expected setup flow is:

```bash
pnpm vercel:link:app
pnpm vercel:link:web
pnpm vercel:link:api
pnpm --dir apps/api exec vercel integration add neon
pnpm --dir apps/api exec vercel integration add resend
pnpm --dir apps/api exec vercel integration add stripe
pnpm --dir apps/app exec vercel integration add posthog
pnpm --dir apps/app exec vercel integration add stripe
pnpm --dir apps/web exec vercel integration add posthog
pnpm --dir apps/web exec vercel integration add stripe
```

Install Marketplace integrations on the Vercel project that needs the
corresponding env vars. In the current split, `apps/api` owns server-side Neon,
Blob, Resend, and Stripe secrets. `apps/app` and `apps/web` own browser-facing
analytics and publishable payment values.

Vercel Blob is created from the project Storage tab or the Vercel Blob CLI and
then connected to the project so `BLOB_READ_WRITE_TOKEN` is injected.

## Shared Environment Variables

Use Vercel Shared Environment Variables only for hand-authored values that must
stay identical across multiple Vercel projects in this monorepo. Shared
variables are team-level values that can be linked to more than one project;
updating the shared value updates every linked project.

Project-level variables still win when a project-level variable and a shared
variable have the same key and environment. Use that override behavior
intentionally and avoid keeping duplicate project-level copies around after a
value becomes shared.

Marketplace integration variables are different. Treat integration-created
values from Stripe, PostHog, Neon, Blob, and similar providers as
project-local outputs of that project integration. Vercel may not allow those
provider-created variables to become shared variables. If two projects need the
same provider value, either connect the provider to both projects or create a
manual shared alias only when this repository is intentionally taking ownership
of value rotation.

Current guidance for the `apps/app`, `apps/web`, and `apps/api` split:

| Variable                             | Shared? | App project owner       | Notes                                                                                      |
| ------------------------------------ | ------- | ----------------------- | ------------------------------------------------------------------------------------------ |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | No      | `apps/app`, `apps/web`, maybe `api` | Integration-created. Browser-safe; app and web are browser consumers.      |
| `STRIPE_PUBLISHABLE_KEY`             | No      | `apps/api`              | Integration-created. Server-readable publishable key if provider tooling creates it.       |
| `STRIPE_SECRET_KEY`                  | No      | `apps/api`              | Server-only. Keep out of browser projects unless a concrete server-side route needs it.    |
| `STRIPE_FIXED_MONTHLY_PRICE_ID`      | No      | `apps/api`              | Hand-authored or script-created fixed monthly Stripe Price id for hosted Checkout.          |
| `STRIPE_WEBHOOK_SECRET`              | No      | `apps/api`              | Endpoint-specific Stripe webhook signing secret from `stripe listen` or the hosted webhook endpoint. |
| `STRIPE_MCP_KEY`                     | No      | `apps/api`              | Integration-created agent/provider tooling key. Source from `apps/api/.env.local`.         |
| `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN`  | No      | `apps/app`, `apps/web`  | Integration-created public capture token. API only needs it if server-side capture exists. |
| `NEXT_PUBLIC_POSTHOG_HOST`           | No      | `apps/app`, `apps/web`  | Integration-created public PostHog host.                                                   |
| `POSTHOG_LOGS_API_KEY`               | No      | `apps/api`              | Server-side PostHog project API key for Logs. Keep separate from public analytics env names. |
| `POSTHOG_LOGS_HOST`                  | Maybe   | `apps/api`              | Explicit PostHog Logs ingest host. Defaults to `https://us.i.posthog.com`.                 |
| `FLAGS_SECRET`                       | Yes     | `apps/app`, `apps/web`, `apps/api` | Hand-authored. Use the same value for each app that consumes feature flags or exposes the Flags Explorer endpoint. |
| `DATABASE_URL`                       | No      | `apps/api`              | Integration-created. Keep deployment DB scoped to the API project.                         |
| `NEXT_PUBLIC_API_URL`                | Maybe   | `apps/app`, `apps/web`, `apps/api` | Hand-authored fallback URL. Vercel relatedProjects are preferred for branch previews. |
| `NEXT_PUBLIC_APP_URL`                | Maybe   | `apps/app`, `apps/web`, `apps/api` | Hand-authored fallback URL. Vercel relatedProjects are preferred for branch previews. |
| `NEXT_PUBLIC_WEB_URL`                | Maybe   | `apps/app`, `apps/web`, `apps/api` | Hand-authored fallback URL. Vercel relatedProjects are preferred for branch previews. |
| `BETTER_AUTH_URL`                    | Maybe   | `apps/api`              | Stable API origin fallback. If omitted on Vercel, the API app falls back to `VERCEL_URL`.  |
| `BLOB_READ_WRITE_TOKEN`              | No      | `apps/api`              | Integration-created. Server-side storage writes should stay off the browser project.       |
| `EMAIL_DELIVERY_MODE`                | Maybe   | `apps/api`              | Hand-authored `capture` or `resend` selector. Preview and Production provider delivery should use `resend`. |
| `RESEND_API_KEY`                     | No      | `apps/api`              | Provider secret. Server-side email delivery belongs to the API project.                    |
| `RESEND_FROM`                        | Maybe   | `apps/api`              | Hand-authored sender. Can be shared only if multiple projects send from the same address.  |

Example `RESEND_FROM` values for a verified `example.com` sender domain:

```txt
Development -> development@example.com
Preview     -> preview@example.com
Production  -> contact@example.com
```

Replace `example.com` with the product's verified sending domain before adding
these values to Vercel.

For local development, keep Development env optional. The default harness path
uses local Postgres and generated per-worktree resources. It is reasonable for
Neon, PostHog, and other provider-backed values to target only Production and
Preview unless local cloud-parity checks need them.

For Neon/Postgres, prefer the canonical `DATABASE_URL` name for the primary app
database. Custom prefixes are useful when connecting multiple resources of the
same kind, but a prefixed variable such as `STORAGE_URL` will not satisfy code
that validates `DATABASE_URL` unless we deliberately add and document that
alias.

After installing integrations, inspect and pull project env when local parity is
needed. Pull into the linked app's `.env.local`, not the repository root. This
matches the Vercel project boundary and the Next Forge convention that
deployable apps own their runtime env files:

```bash
pnpm vercel:env:ls:web
pnpm vercel:env:pull:web
pnpm vercel:env:ls:app
pnpm vercel:env:pull:app
pnpm vercel:env:ls:api
pnpm vercel:env:pull:api
```

Apps own runtime `.env.local` files. Package `.env.example` files are
reference-only and should mirror the provider contract, not become the primary
place for local secrets. Provider CLIs and MCP servers should source the
relevant app `.env.local` file when they need project credentials.

## Rules

- Prefer provider/Vercel variable names exactly as provisioned.
- Do not add aliases like `RESEND_TOKEN` when the provider gives us
  `RESEND_API_KEY`.
- Keep integration variables optional until code paths that need them are
  implemented; fail loudly at the point of use.
- Keep generated local harness values separate from Vercel-provisioned
  deployment values.
- Do not run `vercel` from the repository root for normal app deployments. Link
  and deploy from the app directory that owns the Vercel project.
- Pull Vercel Development env into the owning app's `.env.local`, for example
  `pnpm vercel:env:pull:app`, `pnpm vercel:env:pull:web`, or
  `pnpm vercel:env:pull:api`.
- Prefer shared environment variables only for hand-authored values we control.
  Do not assume Marketplace integration-created variables can or should become
  shared variables.
- When adding a new Marketplace-backed package, update this map, the package
  typed env contract, the consuming app `.env.example`, and `turbo.json`.
