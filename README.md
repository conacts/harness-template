# harness-template

A TypeScript starter repository for agent-built applications.

The template is optimized around one core runtime idea: every worktree must be
able to derive its own local resources so agents can build, test, browse, and
debug in parallel without sharing mutable application state.

## Current Shape

- `apps/api`: Hono API surface.
- `apps/cli`: agent-friendly smoke-test CLI for the API and harness.
- `apps/email`: React Email preview surface.
- `apps/web`: Next.js application shell.
- `apps/studio`: Drizzle Studio dev surface.
- `packages/analytics`: PostHog, Vercel Analytics, and Google Analytics helpers.
- `packages/api`: shared Hono app and API domain modules.
- `packages/api-client`: generated OpenAPI contract types for local clients.
- `packages/auth`: Better Auth server config, API key policy, and auth helpers.
- `packages/cron`: typed Vercel Cron job definitions.
- `packages/db`: Drizzle schema, migrations, and database client.
- `packages/deployment`: Vercel/local URL resolution helpers.
- `packages/email`: React Email templates and Resend client helpers.
- `packages/feature-flags`: Vercel Flags definitions, access helpers, and
  toolbar wiring.
- `packages/harness`: single home for harness runtime logic and CLI commands.
- `packages/next-config`: shared Next.js configuration defaults.
- `packages/observability`: repository stance for Vercel Observability.
- `packages/payments`: Stripe env contract and server-side SDK helpers.
- `packages/queues`: Vercel Queues event envelope, topic, publisher, and
  consumer helpers.
- `packages/seo`: Next metadata and JSON-LD helpers.
- `packages/storage`: Vercel Blob exports and storage environment contract.
- `packages/ui`: shared shadcn/ui component package.
- `packages/typescript-config`: shared TypeScript configuration.
- `packages/vitest-config`: shared Vitest config presets.
- `packages/workflows`: Vercel Workflow definitions and starter helpers.
- `knip.json`: unused-file, unused-export, and dependency hygiene checks.
- `.oxlintrc.json`: root Oxlint configuration.
- `lefthook.yml`: local git hook configuration.
- `lint-staged.config.mjs`: staged-file formatting configuration.
- `.agents/skills`: repository-pinned agent skills.
- `docs/harness`: harness standards, runtime expectations, and local machine
  assumptions.
- `docs/production-checklist.md`: production launch checklist adapted from
  Vercel's guidance.
- `.repos`: gitignored reference clone and experiment area.

## Commands

```bash
pnpm install
cp .env.example .env.local
pnpm codex:setup
pnpm cli health
pnpm cli ready
pnpm cli identity
pnpm cli doctor
pnpm cli api-keys context --key <key>
pnpm dev
pnpm dev:services
pnpm dev:cleanup
pnpm dev:direct
pnpm build
pnpm start
pnpm d3k:errors
pnpm d3k:logs
pnpm db:generate
pnpm db:migrate
pnpm db:studio
pnpm lint
pnpm knip
pnpm openapi:generate
pnpm openapi:check
pnpm gen
pnpm format:staged
pnpm format:check
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm test:unit
pnpm test:int
pnpm runtime:setup
pnpm runtime:doctor
pnpm vercel:link:api
pnpm vercel:link:web
pnpm vercel:env:ls:api
pnpm vercel:env:ls:web
pnpm vercel:env:pull:api
pnpm vercel:env:pull:web
```

Vitest is the standard test runner for TypeScript and React code in this repo.
T3 Env is the standard for typed environment variable contracts.
Effect is the standard internal model for non-trivial typed failures,
orchestration, resource ownership, and deterministic runtime behavior.
Tracked `.env.example` files document expected values. Local `.env.local`
files are private and ignored at every workspace level.

## Harness Direction

The target local lifecycle is:

1. `pnpm bootstrap`: install dependencies and perform DB-free preparation.
2. `pnpm runtime:setup`: derive worktree-specific resources and write local
   runtime files.
3. `pnpm dev`: start one d3k supervisor that launches the API, web app, React
   Email preview, and Drizzle Studio behind harness-named portless URLs such as
   `https://web.<workspace>.localhost`.
4. `pnpm dev:services`: start the same portless service set without the d3k
   wrapper when debugging the supervisor itself.
5. `pnpm dev:cleanup`: stop current-worktree portless service processes after
   an interrupted dev session.
6. `pnpm runtime:doctor`: emit a redacted JSON report for env, resource,
   Postgres, migration, portless, app, and browser-readiness checks.
7. `pnpm ready`: compose setup plus verification into a one-command confidence
   path.

These commands form the initial contract and will deepen as the harness grows.

`pnpm start` builds the workspace, then starts only the API and web app in a
production-style local run on deterministic direct loopback ports. It does not
start d3k, portless, or Drizzle Studio.

`pnpm dev:direct` starts the same services on deterministic direct loopback
ports from `.harness/workspace.json`, without d3k or portless. Prefer the d3k
and portless path for normal browser, auth, cookie, and agent workflows; use
direct URLs only for fallback diagnostics.

Start with [AGENTS.md](AGENTS.md). For a new checkout, follow
[docs/harness/fresh-developer-setup.md](docs/harness/fresh-developer-setup.md).
Then read
[docs/harness/vision.md](docs/harness/vision.md) and
[docs/harness/worktree-runtime.md](docs/harness/worktree-runtime.md). Read
[docs/harness/api.md](docs/harness/api.md) before changing API or CLI
boundaries. Read
[docs/harness/effect.md](docs/harness/effect.md) before introducing or
migrating Effect-based internals. Read
[docs/harness/vercel-marketplace.md](docs/harness/vercel-marketplace.md) before
adding or renaming provider-backed environment variables. Read
[docs/harness/deployment.md](docs/harness/deployment.md) before changing
Vercel project linking or deployment setup. Read
[docs/harness/codex-mcp.md](docs/harness/codex-mcp.md) before adding
repo-scoped Codex MCP servers.
