# Deployment Runbook

Read [`deployment-support-policy.md`](./deployment-support-policy.md) before
changing a deployment target or deciding which environment owns a capability.
It assigns local development, Vercel previews, Dokploy staging, and Vercel
production distinct responsibilities and defines the review boundary against
provider-parity work.

This repository supports isolated local worktrees, a bounded self-hosted
staging runtime, and Vercel deployments. Local agent work should keep using
`pnpm runtime:setup` and the machine-local Postgres harness. Vercel projects own
Preview and Production provider configuration.

For the LAN/VPN-only Dokploy staging contract, use
[`dokploy-staging.md`](./dokploy-staging.md). That runbook intentionally stops
short of recreating Vercel: it defines one stable deployment of `main`, one
Postgres service, explicit URLs, and conservative provider behavior.
[`cs-box-deployments.md`](./cs-box-deployments.md) records which parts are
implemented, the outbound-only automatic deployment design, and how it remains
separate from scheduled Codex delivery automation.

Use [`../production-checklist.md`](../production-checklist.md) before launch to
review operational excellence, security, reliability, performance, and cost
readiness.

## Projects

Create one Vercel project per deployable app:

| App        | Vercel project root | Purpose                        |
| ---------- | ------------------- | ------------------------------ |
| `apps/app` | `apps/app`          | Product application shell.     |
| `apps/web` | `apps/web`          | Marketing and docs shell.      |
| `apps/api` | `apps/api`          | Server-side API and providers. |

In each Vercel project's Settings -> General:

```txt
harness-template-app Root Directory -> apps/app
harness-template-web Root Directory -> apps/web
harness-template-api Root Directory -> apps/api
Include source files outside Root Directory -> enabled
```

All deployable app projects must keep source files outside the root directory
available so workspace packages can build. Vercel can infer the Turborepo
filter from each project root, so the app and web project build command can
stay:

```bash
turbo build
```

The API project deliberately overrides that default in `apps/api/vercel.json`:

```bash
pnpm build && pnpm db:migrate:vercel
```

The package build creates and validates the complete Nitro/Vercel artifact
first. The second command is an explicit deployment step outside Turbo's
cacheable `build` task, so a cache hit cannot skip a required Preview or
Production migration. A failed artifact build never advances the hosted
database.

Create and connect each Vercel project from the Git monorepo, not by uploading
an app subdirectory as a standalone project. A deployment upload that only
contains `apps/app` will not include `pnpm-workspace.yaml`, `pnpm-lock.yaml`,
or `packages/*`; Vercel can then fall back to `npm install`, and npm cannot
resolve this repository's `workspace:*` dependencies.

The API app keeps a single Hono entrypoint and runs it through Nitro:

```txt
apps/api/src/server.ts    Hono entrypoint; default-exports the Hono app.
apps/api/nitro.config.ts  Workflow-aware Nitro adapter for dev, build, and start.
apps/api/vercel.json      Vercel crons, queue triggers, and related projects.
```

`apps/api/src/server.ts` wires workflow starters to Workflow DevKit only when an
`enabled-product` cron job exists, and wires API project events to Vercel Queues
only in the Vercel runtime. Self-hosted deployments are treated as deployed for
environment validation, local-dev tool exclusion, shared ingress rate limits,
and in-memory storage exclusion, but do not enable Vercel Queues. Local
worktree and e2e runs should only use hosted provider credentials when that
behavior is explicitly under test.

`apps/api/vercel.json` is the source of truth for API project cron and queue
trigger configuration. `apps/api/nitro.config.ts` copies cron definitions into
Nitro's Vercel Build Output API config, and
`apps/api/scripts/build-vercel-queue-consumers.ts` copies queue trigger
definitions into generated Vercel function configs. This keeps local Nitro
builds, Vercel prebuilt output, and platform deployment settings aligned.

Remote Turbo cache is linked from the repository root:

```bash
turbo login
turbo link
```

If Turbo reports remote cache write-permission warnings, verify the active
Vercel team role has Remote Cache Artifact write access or configure the correct
`TURBO_TOKEN` for the team before treating it as a repository issue.

## GitHub

Push the repository to GitHub first, then connect the GitHub repository to the
Vercel projects in the Vercel dashboard. The local `.vercel/` folders are
ignored and should not be committed.

Pull-request verification is local and commit-bound. Run targeted DB/e2e checks
when the change needs them, push the branch, and use `pnpm signoff:ci` to run the
root `pnpm ci:pr` contract and publish `signoff/ci` for the exact SHA. The
tracked GitHub Actions workflow is a manually triggered parity diagnostic and
calls `pnpm ci:pr` directly; it is not a second check definition. `pnpm verify`
remains the heavier gate for database setup, build, typecheck, lint, and
standard tests when broad coverage is needed. Do not add CI-only database setup
that bypasses the harness contract. See [`signoff.md`](./signoff.md).

Git deployments are the source of truth for Preview and Production app
deployments. They give Vercel the full monorepo checkout, apply each project's
configured root directory, and provide related-project metadata for sibling
deployment URLs. Direct CLI deployments are useful diagnostics, but they do not
receive `VERCEL_RELATED_PROJECTS`; pass explicit `NEXT_PUBLIC_*_URL` fallback
values when using the CLI to test a deployable app.

## Local Links

Link each app directory to its Vercel project:

```bash
pnpm vercel:link:web
pnpm vercel:link:app
pnpm vercel:link:api
```

If a Vercel project is deleted and recreated, the ignored app-local
`.vercel/project.json` may point at the old project ID. Re-run the matching
link command before using `pnpm vercel:env:*` scripts or local Vercel CLI
diagnostics.

Inspect and pull app-local Development env when provider tooling needs it:

```bash
pnpm vercel:env:ls:web
pnpm vercel:env:pull:web
pnpm vercel:env:ls:app
pnpm vercel:env:pull:app
pnpm vercel:env:ls:api
pnpm vercel:env:pull:api
```

These commands write ignored files:

```txt
apps/web/.env.local
apps/app/.env.local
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
INGRESS_RATE_LIMIT_IDENTITY_SECRET
```

Provider values:

```txt
BLOB_READ_WRITE_TOKEN
EMAIL_DELIVERY_MODE
VERCEL_REGION
RESEND_API_KEY
RESEND_FROM
STRIPE_SECRET_KEY
STRIPE_PUBLISHABLE_KEY
STRIPE_MCP_KEY
LOGGER_DRAIN
POSTHOG_LOGS_API_KEY
POSTHOG_LOGS_HOST
```

`DATABASE_URL` should come from Neon for Preview and Production. Keep Neon out
of Development unless doing an explicit cloud-parity check.

After the API artifact builds successfully, the Vercel build command applies
the checked-in Drizzle migrations when Vercel identifies the deployment as
Preview or Production. A missing `DATABASE_URL` or failed migration fails that
deployment before it can receive traffic. The migration command is outside
Turbo's cached build graph and is not part of the ordinary package build.
Ordinary local builds, including the `VERCEL=1` output inspection below,
remain database-free; use `pnpm db:setup` for the local worktree database.

### Pull-request database lifecycle

`.github/workflows/preview-database.yml` owns Preview database provisioning and
cleanup for same-repository pull requests. It executes only the workflow from
the trusted base revision; fork pull requests are excluded. On open, reopen, or
synchronize it creates or reuses the deterministic Neon branch for that pull
request, then upserts branch-specific `DATABASE_URL` and
`PREVIEW_DATABASE_REVISION_SHA` values on the API Vercel project. On close it
removes those Vercel values before deleting the Neon branch. A bounded
six-hour reconciliation also removes missed-close and TTL-expired resources.

Configure these GitHub Actions secrets:

```txt
NEON_API_KEY
VERCEL_TOKEN
```

Configure these GitHub Actions variables:

```txt
NEON_PROJECT_ID
NEON_PARENT_BRANCH_ID
NEON_DATABASE_NAME
NEON_ROLE_NAME
VERCEL_API_PROJECT_ID
VERCEL_TEAM_ID
PREVIEW_DATABASE_MAX_ACTIVE
PREVIEW_DATABASE_TTL_HOURS
PREVIEW_DATABASE_ESTIMATED_HOURLY_COST_USD
PREVIEW_DATABASE_MAX_HOURLY_COST_USD
```

The Vercel token must be limited to the owning team/project and the Neon key to
the non-production project. The workflow emits only stable identifiers and
status; it never prints provider response bodies, tokens, or connection URLs.
Re-running the same event is safe. Provider failures are explicit and
retryable, while a capacity or cost-policy rejection fails before creation.

The API migration step requires the branch-specific revision value to exactly
match `VERCEL_GIT_COMMIT_SHA` for Preview. Missing or stale metadata fails the
deployment before migrations. Production rejects the Preview revision marker,
so this lifecycle cannot silently attach its database to Production or the
Dokploy runtime.

Operators can replay a captured GitHub event with `pnpm preview-database
<event-path>`. A manual provision or cleanup must supply both the pull-request
number and its exact head branch. Use `workflow_dispatch` for provider-backed
recovery; do not put provider credentials in a local worktree.

Preview and Production may share the `apps/api` Vercel project, but they must
not share provider resources or credentials. Production Marketplace resources
must be connected to Production only. A Preview provider capability must use a
separate non-production resource or sandbox connected to Preview only; leave
the capability disabled, captured, or fake when that boundary is unavailable.
See [`vercel-marketplace.md`](./vercel-marketplace.md) for the resource
connection and audit procedure.

Keep `BLOB_READ_WRITE_TOKEN` out of Preview. Current storage object keys are
owner-scoped but not pull-request-scoped, so sharing a non-production Blob
store would allow isolated Preview databases to address colliding object keys.
Preview Blob can be enabled only after deterministic pull-request prefixing and
namespace cleanup are implemented and verified.

Do not configure one default Preview `DATABASE_URL`. Preview database
provisioning must set a branch-specific value for the pull request's isolated
logical database or provider-native branch. A missing branch-specific database
must fail the Preview deployment instead of falling back to Production or
Dokploy staging.

Do not set `QUEUE_TOPIC_PREFIX` in Vercel project env unless the producer topic
names and `vercel.json` consumer trigger topics are changed together.
Vercel Queues authentication should use the SDK's Vercel OIDC flow. Vercel sets
`VERCEL_REGION` automatically, but local polling tests may provide it explicitly.

`BETTER_AUTH_SECRET` should be a strong random value with at least 32
characters. Generate distinct Preview and Production values. Keep it out of
Development so the local harness can generate worktree-specific values.

`INGRESS_RATE_LIMIT_IDENTITY_SECRET` must be a strong random value with at
least 32 characters. Generate distinct Preview and Production values. Within
each environment, set its value identically in the API and app projects. It
signs the preserved browser rate-limit identity on app-to-API requests; never
expose it through a `NEXT_PUBLIC_*` variable.

`CRON_SECRET` should be a strong random value with at least 32 characters. Set
it in Production before promoting a job to `enabled-product`. The default
organization digest example is disabled, so Preview, Production, and local
development can omit it unless directly testing the opt-in route module.

`FLAGS_SECRET` should be shared with any app project that consumes feature flags
or exposes a Flags Explorer endpoint. Generate a distinct value per environment
and share it only among the app projects in that environment.

Set `LOGGER_DRAIN=posthog` only when the API project should send operational
logs to PostHog Logs. Then set `POSTHOG_LOGS_API_KEY` with a `phc_` PostHog
project API key and, if the default US ingest host is wrong for the project,
`POSTHOG_LOGS_HOST`. Do not reuse `NEXT_PUBLIC_POSTHOG_*` analytics values for
logger drains.

The API Vercel build output must match the enabled cron entries from
`apps/api/vercel.json`. With the default organization digest example disabled,
both sources contain an empty cron list. Verify the emitted config with:

```bash
VERCEL=1 pnpm --filter api build
cat apps/api/.vercel/output/config.json
```

Enable Fluid Compute for the API project before relying on workflows in
production. Workflow DevKit can run without it, but Fluid Compute reduces
resume overhead and is the intended Vercel runtime mode for suspended
workflows.

`BETTER_AUTH_URL` should point at the deployed API origin for stable
environments. Keep it out of Development for normal harness work. When
`BETTER_AUTH_URL` is not provided on Vercel, the API app falls back to its own
`VERCEL_URL`.

The API project also accepts the URL fallback contract:

```txt
NEXT_PUBLIC_API_URL=https://api.example.com
NEXT_PUBLIC_APP_URL=https://app.example.com
NEXT_PUBLIC_WEB_URL=https://www.example.com
```

`BETTER_AUTH_URL` must match the resolved API URL. Set both explicitly for
stable Production or Staging domains. For branch previews, omit both values and
let Vercel provide the API deployment URL through `VERCEL_URL`.

Example sender values for a verified `example.com` domain:

```txt
Development -> development@example.com
Preview     -> preview@example.com
Production  -> contact@example.com
```

Replace `example.com` with the product's verified Resend sending domain.
Set `EMAIL_DELIVERY_MODE=resend` in Preview and Production when invitations
should leave the process. When Preview has no verified non-production Resend
connection, set `EMAIL_DELIVERY_MODE=capture` explicitly in the `apps/api`
Preview environment. Do not leave it unset: hosted Preview runs with
production-mode Node semantics and fails invitation delivery without an
explicit mode. Local development and tests default to deterministic capture;
Production without an explicit mode fails at the send boundary.

## apps/app Env

The app project owns product-application browser values:

```txt
INGRESS_RATE_LIMIT_IDENTITY_SECRET
NEXT_PUBLIC_API_URL
NEXT_PUBLIC_APP_URL
NEXT_PUBLIC_WEB_URL
NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN
NEXT_PUBLIC_POSTHOG_HOST
FLAGS_SECRET
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
NEXT_PUBLIC_GA_MEASUREMENT_ID
```

`INGRESS_RATE_LIMIT_IDENTITY_SECRET` is also required in Preview and
Production. Use the same strong server-only value as `apps/api`; it lets the
app sign the browser rate-limit identity before forwarding a request to the
API.

PostHog can stay Preview and Production only. If local capture is desired,
enable the PostHog variables for Development and run `pnpm vercel:env:pull:app`.

`VERCEL_URL` only points to the current project, so the app project cannot
discover API or marketing web projects from its own Vercel system variables.
This repository uses Vercel related projects to discover sibling projects and
explicit `NEXT_PUBLIC_*_URL` values as fallbacks.

## apps/web Env

The web project owns marketing/docs browser values:

```txt
NEXT_PUBLIC_API_URL
NEXT_PUBLIC_APP_URL
NEXT_PUBLIC_WEB_URL
NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN
NEXT_PUBLIC_POSTHOG_HOST
FLAGS_SECRET
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
NEXT_PUBLIC_GA_MEASUREMENT_ID
```

PostHog can stay Preview and Production only. If local capture is desired,
enable the PostHog variables for Development and run `pnpm vercel:env:pull:web`.

`VERCEL_URL` only points to the current project, so the web app cannot discover
the API or product app projects from its own Vercel system variables. This
repository uses Vercel related projects for sibling URLs and explicit
`NEXT_PUBLIC_*_URL` values as fallbacks.

## Related Projects

Vercel related projects are the preferred cross-project URL mechanism for this
monorepo. They let app projects discover matching sibling deployments for
Production, custom environments, and branch previews without buying or assigning
a custom domain for each deployment.

Related projects have platform constraints: the linked projects must belong to
the same repository, each app can list at most three related projects, and the
metadata is injected for Vercel Git deployments rather than direct CLI
deployments. A missing `VERCEL_RELATED_PROJECTS` value during `vercel deploy` is
expected; use explicit URL fallbacks for that diagnostic path.

Current related project config:

```txt
apps/app/vercel.json -> harness-template-api, harness-template-web
apps/web/vercel.json -> harness-template-api, harness-template-app
apps/api/vercel.json -> harness-template-web, harness-template-app
```

Each file stores sibling Vercel project IDs. If these Vercel projects are
recreated, update the IDs from the new app-local `.vercel/project.json` files.
The web and API projects include the app project ID so they can resolve app
branch previews without an explicit `NEXT_PUBLIC_APP_URL` fallback.

URL resolution is intentionally simple:

```txt
apps/app NEXT_PUBLIC_API_URL -> related API project URL, else NEXT_PUBLIC_API_URL
apps/app NEXT_PUBLIC_APP_URL -> NEXT_PUBLIC_APP_URL, else VERCEL_URL
apps/app NEXT_PUBLIC_WEB_URL -> related web project URL, else NEXT_PUBLIC_WEB_URL

apps/web NEXT_PUBLIC_API_URL -> related API project URL, else NEXT_PUBLIC_API_URL
apps/web NEXT_PUBLIC_APP_URL -> related app project URL, else optional NEXT_PUBLIC_APP_URL
apps/web NEXT_PUBLIC_WEB_URL -> NEXT_PUBLIC_WEB_URL, else VERCEL_URL

apps/api BETTER_AUTH_URL     -> BETTER_AUTH_URL, else resolved API URL
apps/api NEXT_PUBLIC_API_URL -> NEXT_PUBLIC_API_URL, else BETTER_AUTH_URL, else VERCEL_URL
apps/api NEXT_PUBLIC_APP_URL -> related app project URL, else NEXT_PUBLIC_APP_URL
apps/api NEXT_PUBLIC_WEB_URL -> related web project URL, else NEXT_PUBLIC_WEB_URL
```

Use explicit URL env vars for stable custom domains. Use related projects for
branch-paired previews.

Do not use shared Preview env vars to model branch-paired URLs. Shared Preview
values point every branch at the same sibling origin, while related projects let
each branch deployment resolve the matching API, app, and web deployments from
the same Git ref.

Explicit URL env vars are treated as contracts, not hints. They must be full
URLs with the scheme included, for example `https://api.example.com`. The app
does not add `https://`, remove trailing slashes, or otherwise repair
hand-authored values. If an explicit URL is malformed, validation should fail
early so the Vercel project env can be fixed at the source.

The only URLs this repository coerces are Vercel-owned host values, such as
`VERCEL_URL` and related-project aliases, because Vercel provides those values
as hostnames rather than full URLs.

## Shared Variables

Use Vercel Shared Environment Variables for hand-authored values this
repository owns. Do not assume Marketplace integration-created variables can be
shared.

Potential shared candidates for stable environments:

```txt
FLAGS_SECRET
NEXT_PUBLIC_API_URL
NEXT_PUBLIC_APP_URL
NEXT_PUBLIC_WEB_URL
```

`FLAGS_SECRET` is the clearest shared value today. URL variables are fallbacks,
not the primary branch-preview mechanism. Do not use shared env vars to model
per-branch URLs.

The standard `vercel env` CLI is enough for project-level variables. Run it
from the owning app directory through the root scripts:

```bash
pnpm --dir apps/app exec vercel env add NEXT_PUBLIC_API_URL production
pnpm --dir apps/app exec vercel env add NEXT_PUBLIC_APP_URL production
pnpm --dir apps/app exec vercel env add NEXT_PUBLIC_WEB_URL production
pnpm --dir apps/web exec vercel env add NEXT_PUBLIC_API_URL production
pnpm --dir apps/web exec vercel env add NEXT_PUBLIC_APP_URL production
pnpm --dir apps/web exec vercel env add NEXT_PUBLIC_WEB_URL production
pnpm --dir apps/api exec vercel env add NEXT_PUBLIC_API_URL production
pnpm --dir apps/api exec vercel env add NEXT_PUBLIC_APP_URL production
pnpm --dir apps/api exec vercel env add NEXT_PUBLIC_WEB_URL production
pnpm --dir apps/api exec vercel env add BETTER_AUTH_URL production
pnpm --dir apps/api exec vercel env add BETTER_AUTH_SECRET production
```

Do not repeat stable Production or Dokploy staging URLs for `preview`. Preview
deployments use related-project URLs for branch-paired application origins and
must use preview-scoped data. A missing related-project URL or preview data
resource is a deployment error, not permission to route review traffic through
the persistent staging environment.

For non-secret Production values, piping is acceptable:

```bash
printf '%s' 'https://api.example.com' | pnpm --dir apps/api exec vercel env add NEXT_PUBLIC_API_URL production
```

Do not pipe secrets in shell history. Add `BETTER_AUTH_SECRET` interactively or
through the Vercel dashboard as a sensitive variable.

Use the Vercel dashboard or Vercel API/SDK for team-level Shared Environment
Variables. Shared variables can be useful for stable URLs, but Vercel
related-project metadata is the cleaner answer for branch-paired deployments.

If a provider integration creates the same variable on multiple projects, treat
those as project-local provider outputs. Create a manual shared alias only when
the repository intentionally owns rotation for that value.

## Verification

After changing project env:

```bash
pnpm vercel:env:ls:web
pnpm vercel:env:ls:app
pnpm vercel:env:ls:api
pnpm vercel:env:pull:web
pnpm vercel:env:pull:app
pnpm vercel:env:pull:api
```

## Simulate Deployment Builds

Use this section when a deployment fails and you want to reproduce the Vercel
shape locally before pushing another commit.

Vercel injects system variables during Git deployments. The most important
ones for this repository are:

```txt
VERCEL=1
VERCEL_ENV=production | preview | development
VERCEL_URL=<deployment-hostname-without-protocol>
VERCEL_RELATED_PROJECTS=<JSON metadata for apps/*/vercel.json related projects>
```

`VERCEL_URL` is intentionally a hostname, not a full URL. When passing it to
application code that expects a URL, prefix it with `https://`. Explicit URL
env vars such as `NEXT_PUBLIC_API_URL` are not normalized by application code.

To retrieve the latest ready deployment hostname for each Vercel project:

```bash
read_latest_deployment_url() {
  pnpm --dir "$1" exec vercel ls "$2" --environment production --status READY --format=json \
    | node -e 'let input = ""; process.stdin.on("data", (chunk) => input += chunk); process.stdin.on("end", () => { const data = JSON.parse(input); console.log(data.deployments[0].url); });'
}

WEB_VERCEL_URL="$(read_latest_deployment_url apps/web harness-template-web)"
APP_VERCEL_URL="$(read_latest_deployment_url apps/app harness-template-app)"
API_VERCEL_URL="$(read_latest_deployment_url apps/api harness-template-api)"

printf 'web: %s\napp: %s\napi: %s\n' "$WEB_VERCEL_URL" "$APP_VERCEL_URL" "$API_VERCEL_URL"
```

For a Preview deployment, change `--environment production` to
`--environment preview`. To target a specific branch, add a metadata filter such
as `-m githubCommitRef=my-branch`.

The quickest Next.js build simulations use the deployment hostnames directly. This
does not exercise `VERCEL_RELATED_PROJECTS`; it validates that the app can build
without local harness files and with Vercel-style URL values:

```bash
VERCEL=1 \
VERCEL_ENV=production \
VERCEL_URL="$APP_VERCEL_URL" \
NEXT_PUBLIC_API_URL="https://$API_VERCEL_URL" \
NEXT_PUBLIC_APP_URL="https://$APP_VERCEL_URL" \
NEXT_PUBLIC_WEB_URL="https://$WEB_VERCEL_URL" \
pnpm --filter app build

VERCEL=1 \
VERCEL_ENV=production \
VERCEL_URL="$WEB_VERCEL_URL" \
NEXT_PUBLIC_API_URL="https://$API_VERCEL_URL" \
NEXT_PUBLIC_APP_URL="https://$APP_VERCEL_URL" \
NEXT_PUBLIC_WEB_URL="https://$WEB_VERCEL_URL" \
pnpm --filter web build
```

The API deployable entrypoint should import as a Hono app without starting the
local Node server:

```bash
VERCEL=1 \
VERCEL_ENV=production \
VERCEL_URL="$API_VERCEL_URL" \
DATABASE_URL="postgresql://user:password@localhost:5433/harness_template" \
BETTER_AUTH_SECRET="abcdefghijklmnopqrstuvwxyz123456" \
NEXT_PUBLIC_APP_URL="https://$APP_VERCEL_URL" \
NEXT_PUBLIC_WEB_URL="https://$WEB_VERCEL_URL" \
pnpm --filter api exec tsx -e 'void import("./src/server.ts").then((mod) => { if (!mod.default?.fetch) throw new Error("API default export is not a Hono app"); console.log("api entrypoint ok"); })'
```

Use the dummy `DATABASE_URL` only for import/build checks that do not connect to
Postgres. Use a real local or preview database when testing runtime endpoints
such as `/ready`.

For the closest local approximation of Vercel's build pipeline, use
`vercel pull` and `vercel build` from the app directory:

```bash
pnpm --dir apps/app exec vercel pull --yes --environment=preview
pnpm --dir apps/app exec vercel build

pnpm --dir apps/web exec vercel pull --yes --environment=preview
pnpm --dir apps/web exec vercel build

pnpm --dir apps/api exec vercel pull --yes --environment=preview
pnpm --dir apps/api exec vercel build
```

This path validates project settings, install behavior, and build output, but
it still does not prove related-project URL injection. When the failure involves
`NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_APP_URL`, or `NEXT_PUBLIC_WEB_URL`, verify a
Git deployment for the same branch before replacing related-project wiring with
manual environment variables.

Only pull Production env when intentionally debugging a Production-only issue.
The preferred loop is Preview env first, because `vercel pull` writes ignored
local files that contain secrets for the linked project.

Before committing deployment-related code changes:

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm build
pnpm test
pnpm openapi:check
```

## Deferred Provider Env

Stripe webhook secrets are now part of the API app payment contract because the
API owns `/webhooks/stripe`. Do not add queue credential env vars; Vercel
Queues uses the SDK's Vercel OIDC flow.
