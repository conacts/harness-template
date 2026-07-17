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
- Node.js 24.x
- Corepack with pnpm 10.33.4
- GitHub CLI authenticated for repository work
- Skills CLI for repo-pinned agent skill restoration
- Docker or another reachable Postgres-compatible database host
- Vercel CLI for project linking, env inspection, and deployment checks
- agent-browser for d3k crawl and browser verification workflows
- a modern browser

For provider-specific work, install the relevant CLIs from
[`provider-tools.md`](./provider-tools.md), especially Stripe CLI when working
on payments.

## First Checkout

```bash
git clone <repo-url> harness-template
cd harness-template
corepack enable
pnpm install
pnpm skills:install
pnpm build
```

`skills-lock.json` is the tracked agent skill manifest. The installed skill
files under `.agents/skills/` are local generated state and are ignored by git.
`pnpm skills:install` treats the manifest as frozen: the upstream CLI may
rewrite hashes while restoring remote payloads, but the wrapper restores the
reviewed manifest and verifies every installed GitHub payload against its
reviewed folder hash, including legacy entries that do not yet have an immutable
Git ref. Well-known and other external payloads carrying a reviewed hash receive
the same verification. After a successful upstream restore, the wrapper removes
top-level installed payloads that are absent from the reviewed manifest, then
rejects any unexpected payload that remains. It never turns a normal restore
into a skill update.

When intentionally changing skills, keep one pull request to at most six added,
removed, or modified lock entries. Added and modified GitHub skills require an
installable branch or tag in `ref` plus its full commit SHA in
`resolvedCommit`. Every added or modified external skill also records a
versioned, length-prefixed `payloadHash` so path and content bytes cannot be
regrouped without changing the reviewed digest. Run
`pnpm skills:audit:payloads` after restoration to
emit file hashes, immutable source links, byte and estimated-token counts, and
1,000-token review-chunk counts without copying model-visible prompts into logs.
The source-owned `pnpm ci:pr` gate runs `pnpm skills:audit:payloads`. That audit
restores only added or modified skill entries into an isolated temporary
directory. For GitHub sources, it fetches the install ref, peels it to a commit,
and requires that commit to equal `resolvedCommit` before inspecting the
payload. It then enforces the lock-entry cap and payload hashes. A fresh checkout
therefore does not depend on ignored `.agents/skills/` state, while normal full
restoration remains responsible for validating every locked skill.

`pnpm bootstrap` is the one-command install-and-build path:

```bash
pnpm bootstrap
```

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
workspace scope. After renaming, continue with local harness env and runtime
setup below. See [`project-rename.md`](./project-rename.md) for the full boundary.

## Local Harness Env

Root `.env.local` is only for machine-local harness bootstrap values. App
runtime values belong in `apps/*/.env.local`.

```bash
cp .env.example .env.local
```

The default local Postgres base URL is:

```env
HARNESS_POSTGRES_URL=postgres://postgres:postgres@localhost:5433/postgres
```

Edit root `.env.local` only when the local Postgres server uses a different
host, port, user, password, or database. The harness does not discover a
Postgres port for you. If `.env.local` is absent, the harness uses its built-in
fallback URL and `pnpm runtime:setup` warns that machine-local Postgres settings
may need to be copied from `.env.example`.

Do not hand-author generated values such as `DATABASE_URL`,
`BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `HARNESS_API_URL`, or service ports.
Those come from runtime setup.

Reference:

- [`environment.md`](./environment.md)
- [`env-contract.md`](./env-contract.md)
- [`database.md`](./database.md)

## Runtime Setup

Start local Postgres first, then derive this worktree's resources:

```bash
pnpm runtime:setup
pnpm db:setup
pnpm run doctor
```

`pnpm runtime:setup` writes ignored files under `.harness/`, including the resolved env
and workspace manifest for this checkout. The same worktree should derive the
same names on repeated runs.

`pnpm db:setup` creates the derived local worktree database if it is missing and
applies migrations. It is safe to run repeatedly and refuses remote Postgres
hosts. If Postgres is unreachable, the command prints the redacted URL it tried
and recommended fixes: ensure Docker or local Postgres is running, check whether
Postgres is listening on another local port, update `HARNESS_POSTGRES_URL` in
root `.env.local` when needed, then rerun setup.

`pnpm runtime:setup` and `pnpm runtime:doctor` are the lower-level harness
aliases behind these canonical commands. Use `pnpm run doctor`, not
`pnpm doctor`, because `pnpm doctor` is pnpm's own diagnostic command and does
not invoke this repo's script. Use `pnpm --silent run doctor` when an agent
needs raw JSON without pnpm script headers.

The canonical local service URLs are portless HTTPS URLs:

```txt
https://web.<workspace>.localhost
https://api.<workspace>.localhost
https://email.<workspace>.localhost
https://studio.<workspace>.localhost
```

Drizzle Studio is split between a hosted UI and a local bridge. The
`studio.<workspace>.localhost` route is a local launcher that redirects to the
hosted `https://local.drizzle.studio?port=<bridge-port>` UI. The direct bridge
URL is available in `HARNESS_STUDIO_BRIDGE_DIRECT_URL` for diagnostics, but its
root route returning `404 Not Found` is expected.

If the portless HTTPS proxy has not been trusted or cannot bind port `443`, run
the proxy start command from an interactive terminal so the machine can prompt
for approval:

```bash
pnpm portless:proxy:start
```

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
thread, it runs `scripts/codex/setup-worktree.sh`. The script verifies Node.js
24.x first and selects an installed NVM Node 24 runtime when the ambient Codex
process uses another version. It then installs dependencies, restores
repo-pinned skills, prepares `.codex/.env.local`, seeds root
`.env.local` from `.env.example` when missing, derives the worktree runtime env
with `pnpm runtime:setup`, and builds. It does not run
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

`pnpm dev` starts one d3k supervisor. d3k starts `pnpm dev:services`, which
runs the API, product app, marketing web app, React Email preview, and Drizzle
Studio behind worktree-specific portless URLs. Studio's portless URL redirects
to the hosted Drizzle Studio UI while the local bridge stays on an isolated
worktree port. The package service scripts own the portless registrations, so
the route list should contain only canonical service hosts such as
`app.<workspace>.localhost`, `web.<workspace>.localhost`,
`api.<workspace>.localhost`, `email.<workspace>.localhost`, and
`studio.<workspace>.localhost` for this repo. Open `https://localhost/` manually
when you want portless' built-in active-app picker; that picker may include apps
from other running worktrees.

Useful follow-up commands:

```bash
pnpm d3k:errors
pnpm d3k:logs
pnpm d3k:logs:server
pnpm d3k:logs:browser
pnpm logs
pnpm logs:errors
pnpm dev:cleanup
```

`pnpm logs` and `pnpm logs:errors` read structured evlog events from
`.evlog/logs`. Use them when an agent needs machine-readable request or error
context. Use the d3k commands when you need the combined server, browser,
network, and screenshot view.

Use direct mode only for fallback diagnostics:

```bash
pnpm dev:direct
```

Use production-style local start only when you want built API, app, and web
artifacts on deterministic direct ports:

```bash
pnpm start
```

`pnpm start` does not start d3k, portless, React Email preview, or Drizzle
Studio.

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
- Portless certificate or port error: run `pnpm portless:proxy:start` from an
  interactive terminal.
- Stale local service registrations: run `pnpm dev:cleanup`.
- CLI JSON mixed with pnpm lifecycle banners: use `pnpm --silent cli ...`.
- Generated OpenAPI drift: run `pnpm openapi:generate`, then
  `pnpm openapi:check`.
- Provider values missing locally: pull Development env into the owning app,
  not the repository root.
