# Deployment Runbook

This repository is designed for local worktree isolation first and Vercel
deployment second. Local agent work should keep using `pnpm runtime:setup` and
the machine-local Postgres harness. Vercel projects own Preview and Production
provider configuration.

## Projects

Create one Vercel project per deployable app:

| App        | Vercel project root | Purpose                        |
| ---------- | ------------------- | ------------------------------ |
| `apps/web` | `apps/web`          | Browser-facing Next.js app.    |
| `apps/api` | `apps/api`          | Server-side API and providers. |

Both projects should keep source files outside the root directory available so
workspace packages can build. Vercel can infer the Turborepo filter from each
project root, so the project build command can stay:

```bash
turbo build
```

Remote Turbo cache is linked from the repository root:

```bash
turbo login
turbo link
```

## GitHub

Push the repository to GitHub first, then connect the GitHub repository to the
two Vercel projects in the Vercel dashboard. The local `.vercel/` folders are
ignored and should not be committed.

## Local Links

Link each app directory to its Vercel project:

```bash
pnpm vercel:link:web
pnpm vercel:link:api
```

Inspect and pull app-local Development env when provider tooling needs it:

```bash
pnpm vercel:env:ls:web
pnpm vercel:env:pull:web
pnpm vercel:env:ls:api
pnpm vercel:env:pull:api
```

These commands write ignored files:

```txt
apps/web/.env.local
apps/api/.env.local
```

Do not pull Production env into local worktrees.

## Environment Targets

Default local development intentionally does not depend on Vercel Development
env. The harness generates local `DATABASE_URL`, `BETTER_AUTH_SECRET`, and
`BETTER_AUTH_URL` per worktree.

Use Vercel Development env only for optional provider tooling such as Stripe
CLI, Stripe MCP, Resend test sends, or Blob checks.

## apps/api Env

The API project owns server-side provider values.

Required for Preview and Production:

```txt
DATABASE_URL
BETTER_AUTH_SECRET
BETTER_AUTH_URL
```

Provider values:

```txt
BLOB_READ_WRITE_TOKEN
RESEND_API_KEY
RESEND_FROM
STRIPE_SECRET_KEY
STRIPE_PUBLISHABLE_KEY
STRIPE_MCP_KEY
```

`DATABASE_URL` should come from Neon for Preview and Production. Keep Neon out
of Development unless doing an explicit cloud-parity check.

`BETTER_AUTH_SECRET` should be a strong random value with at least 32
characters. Set it in Preview and Production. Keep it out of Development so the
local harness can generate worktree-specific values.

`BETTER_AUTH_URL` should point at the deployed API origin for each deployment
environment. Keep it out of Development for normal harness work.

Example sender values for a verified `example.com` domain:

```txt
Development -> development@example.com
Preview     -> preview@example.com
Production  -> contact@example.com
```

Replace `example.com` with the product's verified Resend sending domain.

## apps/web Env

The web project owns browser-facing values:

```txt
NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN
NEXT_PUBLIC_POSTHOG_HOST
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
NEXT_PUBLIC_GA_MEASUREMENT_ID
```

PostHog can stay Preview and Production only. If local capture is desired,
enable the PostHog variables for Development and run `pnpm vercel:env:pull:web`.

The web project will also need an explicit API URL once deployed web-to-api
traffic is implemented. `VERCEL_URL` only points to the current project, so the
web app cannot discover the API project from its own Vercel system variables.
Use an app-owned variable such as `NEXT_PUBLIC_API_URL` when that wiring lands.

## Shared Variables

Use Vercel Shared Environment Variables for hand-authored values this
repository owns. Do not assume Marketplace integration-created variables can be
shared.

If a provider integration creates the same variable on multiple projects, treat
those as project-local provider outputs. Create a manual shared alias only when
the repository intentionally owns rotation for that value.

## Verification

After changing project env:

```bash
pnpm vercel:env:ls:web
pnpm vercel:env:ls:api
pnpm vercel:env:pull:web
pnpm vercel:env:pull:api
```

Before committing deployment-related code changes:

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm build
pnpm test
pnpm openapi:check
```

## Known Follow-Ups

- Verify the Hono API app has the correct Vercel deployment adapter and routing
  shape before relying on Vercel API deployments.
- Add the explicit web-to-api URL contract once deployed web traffic calls the
  API project.
- Add Stripe webhook env only when a webhook route exists.
