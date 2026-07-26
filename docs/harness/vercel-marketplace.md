# Vercel Marketplace Integration Map

Vercel Preview and Production deployments use the same app projects but
environment-scoped Marketplace resources. Provider integrations should populate
their own environment variables in Vercel; this repository should consume those
names directly instead of introducing repo-specific aliases.

Local worktree development is still harness-owned. `pnpm runtime:setup` generates local
resource variables such as `DATABASE_URL` from machine-local bootstrap inputs.
Vercel deployment uses the Marketplace-provisioned values.

Read [`deployment-support-policy.md`](./deployment-support-policy.md) before
connecting a provider resource. Preview deployments never receive Production
provider credentials or use Dokploy staging resources.

## Provisioned Resources

| Capability          | Provider    | Vercel integration    | Variables this repo should consume                                                                    | App env owner          | Package owner                  | Notes                                                                                                                                                                           |
| ------------------- | ----------- | --------------------- | ----------------------------------------------------------------------------------------------------- | ---------------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Postgres            | Neon        | `neon`                | `DATABASE_URL`                                                                                        | `apps/api`             | `packages/db`, `packages/auth` | Production connects only the Production database. Preview automation supplies one branch-specific database value per pull request; there is no shared Preview fallback. |
| Blob storage        | Vercel Blob | Vercel Storage / Blob | `BLOB_READ_WRITE_TOKEN`                                                                               | `apps/api`             | `packages/storage`             | Connect the Production store to Production only. Keep Preview Blob disabled until object keys include a pull-request namespace and cleanup owns that namespace. |
| Email               | Resend      | `resend`              | `RESEND_API_KEY`; manual `EMAIL_DELIVERY_MODE`, `RESEND_FROM`                                         | `apps/api`             | `packages/email`               | Production and Preview provider delivery use separate API keys/resources. Preview must explicitly select `capture` until its non-production connection is verified. |
| Analytics           | PostHog     | `posthog`             | `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN`, `NEXT_PUBLIC_POSTHOG_HOST`                                       | `apps/app`, `apps/web` | `packages/analytics`           | Use a separate non-production PostHog project for Preview or leave analytics disabled there. `NEXT_PUBLIC_POSTHOG_PROXY_PATH` remains an optional repo-owned override. |
| Operational logs    | PostHog Logs | manual env            | `LOGGER_DRAIN=posthog`, `POSTHOG_LOGS_API_KEY`, `POSTHOG_LOGS_HOST`                                  | `apps/api`             | `packages/logger`              | Server-side operational logs. Keep separate from analytics variables; `POSTHOG_LOGS_API_KEY` should start with `phc_`.                                                         |
| Feature flags       | Vercel      | Vercel Toolbar / Flags Explorer | `FLAGS_SECRET`                                                                                        | `apps/app`, `apps/web`, `apps/api` | `packages/feature-flags`       | Hand-authored shared secret for Vercel Toolbar and Flags Explorer. Generate with `node -e "console.log(crypto.randomBytes(32).toString('base64url'))"`.                         |
| Payments            | Stripe      | `stripe`              | `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `STRIPE_MCP_KEY`, `STRIPE_PUBLISHABLE_KEY`, `STRIPE_SECRET_KEY`, `STRIPE_FIXED_MONTHLY_PRICE_ID`, `STRIPE_WEBHOOK_SECRET` | `apps/app`, `apps/web`, `apps/api` | `packages/payments`            | Production uses live resources only in Production. Preview uses a separate Stripe sandbox/test connection, Price, and webhook endpoint or remains disabled. |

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

## Environment Isolation

An integration resource connection must name its allowed Vercel environment.
The Vercel CLI otherwise connects a newly provisioned resource to Development,
Preview, and Production by default.

Use these rules for every native Marketplace resource:

- connect Production resources to Production only;
- connect distinct sandbox, test, or non-production resources to Preview only;
- do not expose a Production credential to Preview and rely on application
  code to avoid using it;
- leave optional Preview providers unconfigured when a separate resource is
  not available; and
- audit both environment variable sets after every connection change.

For an existing resource connected to every environment, open the integration
resource Settings, set **Allowed Environments** to **Production only**, save,
and rotate its credentials. This removes Development and Preview connections.
Then create or select a separate non-production resource for Preview if the
review workflow needs that provider.

The Preview database is stricter than other optional providers. Do not connect
one database value to all Preview branches. The preview-resource lifecycle
must create or reuse an isolated database or provider-native branch and set
`DATABASE_URL` for that specific Git branch. Until that automation exists, a
database-dependent Preview must fail closed.

Preview Blob is also currently disabled. The storage package creates
organization-, user-, or system-scoped keys without a deployment namespace, so
two isolated Preview databases can still address the same key in a shared
non-production store. Do not set `BLOB_READ_WRITE_TOKEN` in Preview until the
object-key contract includes deterministic pull-request identity and cleanup
can expire that pull request's namespace.

Useful audits from each linked app directory are:

```bash
pnpm --dir apps/api exec vercel env ls production
pnpm --dir apps/api exec vercel env ls preview
pnpm --dir apps/app exec vercel env ls production
pnpm --dir apps/app exec vercel env ls preview
pnpm --dir apps/web exec vercel env ls production
pnpm --dir apps/web exec vercel env ls preview
```

The same variable name may exist in both environments only when it resolves to
the correct environment-scoped resource. Matching secret values across
Production and Preview are a misconfiguration, not a sharing mechanism.

Email capture is also an explicit Preview configuration. A hosted Vercel
Preview runs with production-mode Node semantics, so an unset
`EMAIL_DELIVERY_MODE` fails invitation delivery instead of selecting capture.
When Preview has no verified non-production Resend connection, set
`EMAIL_DELIVERY_MODE=capture` on the `apps/api` Preview environment. Set
`EMAIL_DELIVERY_MODE=resend` only alongside that environment's
`RESEND_API_KEY` and `RESEND_FROM`.

## CLI Setup Shape

For a linked Vercel project, pass `--environment` (`-e`) on every integration
install. Use stable names so operators can identify the resource boundary:

```bash
pnpm vercel:link:app
pnpm vercel:link:web
pnpm vercel:link:api

# Production resources
pnpm --dir apps/api exec vercel integration add neon --name harness-api-production-db -e production --no-env-pull
pnpm --dir apps/api exec vercel integration add resend --name harness-api-production-email -e production --no-env-pull
pnpm --dir apps/api exec vercel integration add stripe --name harness-api-production-payments -e production --no-env-pull
pnpm --dir apps/app exec vercel integration add posthog --name harness-app-production-analytics -e production --no-env-pull
pnpm --dir apps/app exec vercel integration add stripe --name harness-app-production-payments -e production --no-env-pull
pnpm --dir apps/web exec vercel integration add posthog --name harness-web-production-analytics -e production --no-env-pull
pnpm --dir apps/web exec vercel integration add stripe --name harness-web-production-payments -e production --no-env-pull

# Optional Preview-only provider resources; use sandbox/test resources.
pnpm --dir apps/api exec vercel integration add resend --name harness-api-preview-email -e preview --no-env-pull
pnpm --dir apps/api exec vercel integration add stripe --name harness-api-preview-payments -e preview --no-env-pull
pnpm --dir apps/app exec vercel integration add posthog --name harness-app-preview-analytics -e preview --no-env-pull
pnpm --dir apps/app exec vercel integration add stripe --name harness-app-preview-payments -e preview --no-env-pull
pnpm --dir apps/web exec vercel integration add posthog --name harness-web-preview-analytics -e preview --no-env-pull
pnpm --dir apps/web exec vercel integration add stripe --name harness-web-preview-payments -e preview --no-env-pull
```

Install Marketplace integrations on the Vercel project that needs the
corresponding env vars. In the current split, `apps/api` owns server-side Neon,
Blob, Resend, and Stripe secrets. `apps/app` and `apps/web` own browser-facing
analytics and publishable payment values.

Vercel Blob is created from the project Storage tab or the Vercel Blob CLI and
then connected to the project so `BLOB_READ_WRITE_TOKEN` is injected. Connect
the Production store to Production only. Do not connect a shared
non-production store to Preview until the repository implements the
pull-request prefix and cleanup contract above.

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
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | No      | `apps/app`, `apps/web`, maybe `api` | Environment-scoped. Preview uses the sandbox/test publishable key; Production uses its live key. |
| `STRIPE_PUBLISHABLE_KEY`             | No      | `apps/api`              | Environment-scoped server-readable publishable key if provider tooling creates it. |
| `STRIPE_SECRET_KEY`                  | No      | `apps/api`              | Server-only and environment-scoped. Preview uses a Stripe sandbox/test key; Production uses its live key. |
| `STRIPE_FIXED_MONTHLY_PRICE_ID`      | No      | `apps/api`              | Environment-scoped fixed monthly Stripe Price id; Preview and Production do not share Price resources. |
| `STRIPE_WEBHOOK_SECRET`              | No      | `apps/api`              | Environment- and endpoint-specific signing secret from the owning Stripe webhook endpoint. |
| `STRIPE_MCP_KEY`                     | No      | `apps/api`              | Integration-created agent/provider tooling key. Source from `apps/api/.env.local`.         |
| `NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN`  | No      | `apps/app`, `apps/web`  | Environment-scoped public capture token. Preview uses a non-production project or stays disabled. |
| `NEXT_PUBLIC_POSTHOG_HOST`           | No      | `apps/app`, `apps/web`  | Environment-scoped public PostHog host. |
| `POSTHOG_LOGS_API_KEY`               | No      | `apps/api`              | Environment-scoped server-side PostHog project API key for Logs. Keep separate from public analytics env names. |
| `POSTHOG_LOGS_HOST`                  | Maybe   | `apps/api`              | Explicit PostHog Logs ingest host. Defaults to `https://us.i.posthog.com`.                 |
| `FLAGS_SECRET`                       | Yes     | `apps/app`, `apps/web`, `apps/api` | Hand-authored. Use one distinct value per environment and share it only among consuming apps in that environment. |
| `DATABASE_URL`                       | No      | `apps/api`              | Production is Production-only. Preview must receive a branch-specific isolated database value, never one shared Preview fallback. |
| `NEXT_PUBLIC_API_URL`                | Maybe   | `apps/app`, `apps/web`, `apps/api` | Hand-authored fallback URL. Vercel relatedProjects are preferred for branch previews. |
| `NEXT_PUBLIC_APP_URL`                | Maybe   | `apps/app`, `apps/web`, `apps/api` | Hand-authored fallback URL. Vercel relatedProjects are preferred for branch previews. |
| `NEXT_PUBLIC_WEB_URL`                | Maybe   | `apps/app`, `apps/web`, `apps/api` | Hand-authored fallback URL. Vercel relatedProjects are preferred for branch previews. |
| `BETTER_AUTH_URL`                    | Maybe   | `apps/api`              | Production stable-origin fallback. Omit for branch previews so the API uses its deployment URL. |
| `BLOB_READ_WRITE_TOKEN`              | No      | `apps/api`              | Production-only today. Leave Preview unset until storage keys and cleanup are pull-request scoped; server-side writes stay off browser projects. |
| `EMAIL_DELIVERY_MODE`                | Maybe   | `apps/api`              | Hand-authored selector. Preview must explicitly use `capture` or use `resend` with a verified non-production connection. |
| `RESEND_API_KEY`                     | No      | `apps/api`              | Environment-scoped provider secret. Preview uses its non-production key or capture mode. |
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
- Pass `--environment` on every `vercel integration add`; never rely on its
  all-environment default.
- Keep Production native resources Production-only. Use distinct
  non-production resources for Preview or leave the optional capability off.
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
