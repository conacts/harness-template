# Fresh Developer Setup

This is the linear setup path for a developer or agent starting from a fresh
checkout. Deeper reference docs are linked where the details matter.

## Goal

After setup, a developer should be able to:

- install and build the workspace,
- derive isolated local resources for this worktree,
- run the API, product app, marketing web app, React Email preview, and
  Drizzle Studio,
- run tests and verification commands,
- link the deployable apps to Vercel without committing local secrets.

## Machine Prerequisites

Install the baseline tools from
[`machine-requirements.md`](./machine-requirements.md):

- Git
- Node.js 24.15.0
- Corepack with pnpm 10.33.4
- GitHub CLI authenticated for repository work
- Skills CLI for repo-pinned agent skill restoration
- Docker or another reachable Postgres-compatible database host
- Vercel CLI for project linking, env inspection, and deployment checks
- agent-browser for browser verification workflows
- a modern browser

For provider-specific work, install the relevant CLIs from
[`provider-tools.md`](./provider-tools.md), especially Stripe CLI when working
on payments.

The tracked `.nvmrc` selects Node.js 24.15.0. With NVM installed, activate the
repository runtime before running project commands:

```bash
nvm install
nvm use
```

The root `engines.node` contract is enforced during pnpm installation, so a
checkout cannot be prepared under an unsupported Node version.

## First Checkout

```bash
git clone <repo-url> harness-template
cd harness-template
corepack enable
pnpm bootstrap
```

`skills-lock.json` is the tracked agent skill manifest. The installed skill
files under `.agents/skills/` are local generated state and are ignored by git.
`pnpm skills:install` calls the pinned Skills CLI directly and restores the
project skills declared by the manifest. The CLI may refresh ignored payloads
and their recorded `computedHash` values as upstream sources change. Do not
commit routine restore drift. Commit `skills-lock.json` only when a change
intentionally adds, removes, or updates a skill package, source, ref, or path,
or refreshes the baseline alongside a Skills CLI/tooling update. Review that
manifest diff like any other dependency update.

`pnpm bootstrap` is the canonical clean-checkout path. Its exact order is
mechanically enforced:

1. install dependencies from the frozen lockfile;
2. restore repository-pinned skills;
3. create or secure root `.env.local` from `.env.example` without overwriting
   existing operator values;
4. derive private, worktree-specific runtime files with
   `pnpm runtime:setup`; and
5. build the workspace.

The command is fail-fast, DB-free, and idempotent. Running it twice preserves
the same root env, private worktree seed, resource identity, and generated
runtime values. It does not require a reachable Postgres server; database
creation and migrations remain the later `pnpm db:setup` boundary.

The `prepare` script installs Lefthook locally when the checkout is a Git
repository. The pre-commit hook runs staged formatting, `pnpm knip`, and
`pnpm build`.

## Rename A New Project

When this checkout is becoming a new project, use the supported identity command
instead of a repository-wide search and replace:

```bash
pnpm rename "Acme Platform" --dry-run
pnpm rename "Acme Platform"
pnpm rename "Acme Platform" --check
```

Review the dry-run JSON before writing. The command updates Git-tracked project
identity, skips symbolic links and malformed UTF-8, preserves ignored runtime
state and upstream repository references, and does not rename the `@repo/*`
workspace scope. Because the initial bootstrap already generated runtime files
and build artifacts, rerun `pnpm runtime:setup` and `pnpm build` after a rename.
See [`project-rename.md`](./project-rename.md) for the full boundary.

## Local Harness Env

Root `.env.local` is only for machine-local harness bootstrap values. App
runtime values belong in `apps/*/.env.local`. The canonical `pnpm bootstrap`
path has already created or secured this file. To repair a missing file without
re-running the full bootstrap, use:

```bash
pnpm harness bootstrap-env
```

The command preserves existing content by default and repairs the target to
mode `0600`. Use `pnpm harness bootstrap-env --force` only when intentionally
replacing operator values from `.env.example`; do not use ordinary `cp` for
this private file. This env-only command does not create `.harness` runtime
state or acquire worktree resources.

The default local Postgres base URL is:

```env
HARNESS_POSTGRES_URL=postgres://postgres:postgres@localhost:5433/postgres
```

Edit root `.env.local` only when the local Postgres server uses a different
host, port, user, password, or database. The harness does not discover a
Postgres port for you. If `.env.local` is absent, the harness uses its built-in
fallback URL and `pnpm runtime:setup` warns that machine-local Postgres settings
may need to be prepared with `pnpm harness bootstrap-env`.

Do not hand-author generated values such as `DATABASE_URL`,
`BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `HARNESS_API_URL`, or service ports.
Those come from runtime setup.

Reference:

- [`environment.md`](./environment.md)
- [`env-contract.md`](./env-contract.md)
- [`database.md`](./database.md)

## Runtime Setup

`pnpm bootstrap` has already derived this worktree's resources without
connecting to Postgres. Start local Postgres only when database-backed work is
needed, then continue with:

```bash
pnpm db:setup
pnpm run doctor
```

`pnpm runtime:setup` writes ignored private files under `.harness/`, including
the resolved env and workspace manifest for this checkout. It performs no
database connection, creation, or migration. Rerun it directly after changing
root `.env.local`, harness resource configuration, or generated runtime state;
the same worktree derives the same identity on repeated runs.

`pnpm db:setup` creates the derived local worktree database if it is missing and
applies migrations. It reruns the DB-free runtime setup first, is safe to run
repeatedly, and refuses remote Postgres hosts. If Postgres is unreachable, the
command prints the redacted URL it tried and recommended fixes: ensure Docker or
local Postgres is running, check whether Postgres is listening on another local
port, update `HARNESS_POSTGRES_URL` in root `.env.local` when needed, then rerun
setup.

`pnpm runtime:setup` and `pnpm runtime:doctor` are the lower-level harness
aliases behind these canonical commands. Use `pnpm run doctor`, not
`pnpm doctor`, because `pnpm doctor` is pnpm's own diagnostic command and does
not invoke this repo's script. Use `pnpm --silent run doctor` when an agent
needs raw JSON without pnpm script headers.

The canonical local service URLs use Portless HTTP by default:

```txt
http://web.<workspace>.localhost:<portless-proxy-port>
http://api.<workspace>.localhost:<portless-proxy-port>
http://email.<workspace>.localhost:<portless-proxy-port>
http://studio.<workspace>.localhost:<portless-proxy-port>
```

Drizzle Studio is split between a hosted UI and a local bridge. The
`studio.<workspace>.localhost` route is a local launcher that redirects to the
hosted `https://local.drizzle.studio?port=<bridge-port>` UI. The direct bridge
URL is available in `HARNESS_STUDIO_BRIDGE_DIRECT_URL` for diagnostics, but its
root route returning `404 Not Found` is expected.

The Portless proxy leases an unprivileged port per worktree from the range
beginning at `1355`, so starting it does not require `sudo`. Its route, lock,
and proxy state are isolated under `.harness/portless` for that worktree. HTTP
mode does not create or wait for a local CA.

To test TLS-specific behavior, opt the whole worktree into HTTPS in
`harness.config.ts`; service-level protocol settings are intentionally invalid:

```ts
export default defineHarnessConfig({
  portless: {
    protocol: "https",
  },
})
```

Then regenerate runtime state and restart the current worktree:

```bash
pnpm runtime:setup
pnpm dev:cleanup
pnpm dev
```

The generated `PORTLESS_HTTPS=1` makes the selection explicit even when
Portless has persisted an older proxy mode. Run the proxy start command from an
interactive terminal if the machine needs first-time certificate approval.
Switch `protocol` back to `"http"` or remove the override, then repeat the same
three commands to roll back.

Reference:

- [`worktree-runtime.md`](./worktree-runtime.md)

## Codex MCP Setup

Repo-scoped Codex MCP config lives in the tracked `.codex/config.toml`. The
config stays secret-free and keeps optional provider servers disabled by
default. Set up the ignored local env file per worktree when agent MCP access
needs provider credentials:

```bash
pnpm codex:setup
```

This copies `.codex/.env.example` to `.codex/.env.local` only when the local
env file is missing. Codex does not automatically load this file. Use
`pnpm codex:start` when Codex should inherit the local env values before
starting:

```bash
pnpm codex:start
```

The setup command does not inject credentials or enable provider MCP servers
automatically.

Codex app worktrees also use the tracked local environment config at
`.codex/environments/environment.toml`. When Codex creates a worktree-backed
thread, it runs `.codex/setup-worktree.sh`. The script reads the tracked
`.nvmrc`, requires Node.js 24.15.0, and selects that installed NVM runtime when
the ambient Codex process uses another version. It then installs dependencies, restores
repo-pinned skills, clones the ignored `.repos/effect` source reference when
missing, prepares `.codex/.env.local`, runs the same private root env bootstrap
boundary used by `pnpm bootstrap`, derives the worktree runtime env with
`pnpm runtime:setup`, and builds. It does not run
`pnpm db:setup`; run that explicitly when the task needs a migrated local
database.

Never connect MCP servers to production databases. Postgres MCP is local
worktree only and reads the harness-generated `DATABASE_URL`.

Reference:

- [`codex-mcp.md`](./codex-mcp.md)

## Local Development

Use the root dev command for normal work:

```bash
pnpm dev
```

`pnpm dev` starts one lifecycle supervisor, which launches the API, product app,
and marketing web app behind worktree-specific portless URLs. This lightweight
default avoids paying the memory and watcher cost of development tools that are
unrelated to most application work. The package service scripts own the
canonical Portless routes. The supervisor runs current-worktree cleanup before
launch and again after the service process tree exits, forwards termination
signals, and enforces bounded memory and PostCSS worker limits.

Opt into React Email preview and Drizzle Studio only when needed:

```bash
pnpm dev:all
```

Studio's portless URL redirects
to the hosted Drizzle Studio UI while the local bridge stays on an isolated
worktree port. The package service scripts own the portless registrations, so
the route list should contain canonical service hosts such as
`app.<workspace>.localhost`, `web.<workspace>.localhost`,
and `api.<workspace>.localhost`. Full-stack sessions also register
`email.<workspace>.localhost` and `studio.<workspace>.localhost`. Open
`pnpm portless:list` to inspect the current worktree's isolated Portless routes.

Useful follow-up commands:

```bash
pnpm logs
pnpm logs:errors
pnpm dev:cleanup
```

`pnpm logs` and `pnpm logs:errors` read structured evlog events from
`.evlog/logs`. Use them when an agent needs machine-readable request or error
context. Use browser/computer control or committed browser automation for
console, network, interaction, and screenshot evidence.

Use direct mode only for fallback diagnostics:

```bash
pnpm dev:direct
```

Use `pnpm dev:direct:all` when direct-mode diagnostics also require React Email
and Drizzle Studio.

The Next.js app and web development scripts disable framework telemetry so an
interrupted session does not leave detached telemetry flush processes behind.
This does not disable the repository's product analytics or application
observability integrations.

Local Next.js development explicitly uses Turbopack. A previous short-lived
readiness-probe interaction caused unbounded PostCSS evaluator fan-out, so
the root lifecycle supervisor enforces an 8 GiB process-tree RSS limit and a
32-worker PostCSS limit before terminating and cleaning up the current
worktree. Override those limits with `HARNESS_DEV_MAX_RSS_MB` and
`HARNESS_DEV_MAX_POSTCSS_WORKERS` only for an intentional diagnostic run.

Use production-style local start only when you want built API, app, and web
artifacts on deterministic direct ports:

```bash
pnpm start
```

`pnpm start` does not start portless, React Email preview, or Drizzle Studio.

## Verification

Run the focused checks while developing:

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm test:unit
pnpm test:int
pnpm test:e2e
pnpm openapi:check
pnpm workspace:check
pnpm registry:validate
```

Run the fast check list while iterating:

```bash
pnpm ci:pr
```

Install or verify local signoff once per machine, then commit and push the
pull-request branch before the final handoff:

```bash
pnpm signoff:setup
pnpm signoff:setup --check
git push --set-upstream origin HEAD
pnpm signoff:ci
```

The signoff command reruns `pnpm ci:pr` and publishes `signoff/ci` for the
exact pushed commit. See [`signoff.md`](./signoff.md).

Add targeted DB or e2e checks when the change touches persistence, migrations,
running API behavior, or cross-package journeys. Run the heavier confidence path
before broad or high-risk handoffs:

```bash
pnpm verify
```

`pnpm ready` remains an alias for the heavier `pnpm verify` gate. `pnpm test`
runs unit and integration tests. `pnpm test:e2e` is explicit because e2e tests
may start or reuse live local services. Use `pnpm verify:full` when a handoff
should include API e2e coverage.

When changing source distribution or project identity, also run the explicit
disposable gates:

```bash
pnpm registry:check
pnpm rename:check
```

Reference:

- [`testing.md`](./testing.md)
- [`api.md`](./api.md)
- [`docs/api/client.md`](../api/client.md)

## Vercel Project Setup

Create one Vercel project per deployable app:

| App        | Vercel root directory | Purpose                     |
| ---------- | --------------------- | --------------------------- |
| `apps/app` | `apps/app`            | Product application shell.  |
| `apps/web` | `apps/web`            | Marketing and docs shell.   |
| `apps/api` | `apps/api`            | Hono API and providers.     |

In each Vercel project, enable source files outside the root directory so
workspace packages can build.

Link each app locally from the repository root:

```bash
pnpm vercel:link:web
pnpm vercel:link:app
pnpm vercel:link:api
```

Remote Turbo cache is linked from the repository root:

```bash
turbo login
turbo link
```

If Turbo can read but not write remote cache artifacts, check Vercel team access
or the active `TURBO_TOKEN`; this is usually an account/team permission issue,
not a local build failure.

Do not commit `.vercel/` directories. They are ignored local project links.

Reference:

- [`deployment.md`](./deployment.md)

## Marketplace Integrations

Install provider integrations on the Vercel project that consumes the values:

| Capability   | Provider    | Project owner          |
| ------------ | ----------- | ---------------------- |
| Postgres     | Neon        | `apps/api`             |
| Blob storage | Vercel Blob | `apps/api`             |
| Email        | Resend      | `apps/api`             |
| Payments     | Stripe      | `apps/api`, `apps/app`, `apps/web` |
| Analytics    | PostHog     | `apps/app`, `apps/web`             |
| Feature flags | Vercel      | `apps/api`, `apps/app`, `apps/web` |

The repository consumes provider variable names directly, such as
`DATABASE_URL`, `BLOB_READ_WRITE_TOKEN`, `RESEND_API_KEY`,
`NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN`, `STRIPE_SECRET_KEY`, and
`NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`.

Hand-authored values such as `RESEND_FROM`, `BETTER_AUTH_SECRET`, stable
`NEXT_PUBLIC_API_URL`, stable `NEXT_PUBLIC_APP_URL`, stable
`NEXT_PUBLIC_WEB_URL`, `CRON_SECRET`, and `FLAGS_SECRET` can be added in Vercel
project settings when needed.

Stable URL env vars are fallbacks for custom domains and direct CLI diagnostics.
Use app-local `vercel.json` related projects for branch-paired Preview URLs
between `apps/api`, `apps/app`, and `apps/web`; those related-project URLs are
provided by Vercel Git deployments, not by plain `vercel deploy` runs.

Do not pull Production env into local worktrees. Use Development env only for
optional provider parity checks:

```bash
pnpm vercel:env:ls:web
pnpm vercel:env:pull:web
pnpm vercel:env:ls:app
pnpm vercel:env:pull:app
pnpm vercel:env:ls:api
pnpm vercel:env:pull:api
```

These write ignored app-local files:

```txt
apps/web/.env.local
apps/app/.env.local
apps/api/.env.local
```

Reference:

- [`vercel-marketplace.md`](./vercel-marketplace.md)
- [`analytics.md`](./analytics.md)
- [`email.md`](./email.md)
- [`payments.md`](./payments.md)

## Deployment Verification

Before changing deployment setup or provider env:

```bash
pnpm format:check
pnpm lint
pnpm typecheck
pnpm build
pnpm test
pnpm openapi:check
```

When a Vercel deployment fails, reproduce the project shape locally with the
simulation commands in [`deployment.md`](./deployment.md). Use `vercel pull`
and `vercel build` from the app directory for the closest local approximation:

```bash
pnpm --dir apps/web exec vercel pull --yes --environment=preview
pnpm --dir apps/web exec vercel build

pnpm --dir apps/api exec vercel pull --yes --environment=preview
pnpm --dir apps/api exec vercel build
```

Only pull Production env when intentionally debugging a Production-only issue.

## Common Failure Paths

- Missing `.harness/local/resolved.env`: run `pnpm runtime:setup`.
- Postgres connection failure: confirm Docker or local Postgres is running,
  check whether Postgres is listening on another local port, and confirm root
  `.env.local` has the correct `HARNESS_POSTGRES_URL`.
- Portless protocol or port error: run `pnpm runtime:setup`, then
  `pnpm dev:cleanup`. The default HTTP proxy needs no certificate. For an
  explicit HTTPS worktree, run `pnpm portless:proxy:start` from an interactive
  terminal if first-time certificate trust still needs approval. The leased
  proxy port is unprivileged and should not request `sudo` in either mode.
- Stale local service registrations: run `pnpm dev:cleanup`.
- CLI JSON mixed with pnpm lifecycle banners: use `pnpm --silent cli ...`.
- Generated OpenAPI drift: run `pnpm openapi:generate`, then
  `pnpm openapi:check`.
- Provider values missing locally: pull Development env into the owning app,
  not the repository root.
