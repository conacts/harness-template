# harness-template

A TypeScript starter repository for agent-built applications.

The template is optimized around one core runtime idea: every worktree must be
able to derive its own local resources so agents can build, test, browse, and
debug in parallel without sharing mutable application state.

## Current Shape

- `apps/api`: Hono API surface.
- `apps/web`: Next.js application shell.
- `apps/studio`: Drizzle Studio dev surface.
- `packages/api`: shared Hono app and API domain modules.
- `packages/auth`: Better Auth server config, API key policy, and auth helpers.
- `packages/db`: Drizzle schema, migrations, and database client.
- `packages/harness`: single home for harness runtime logic and CLI commands.
- `packages/ui`: shared shadcn/ui component package.
- `packages/typescript-config`: shared TypeScript configuration.
- `.oxlintrc.json`: root Oxlint configuration.
- `lefthook.yml`: local git hook configuration.
- `.agents/skills`: repository-pinned agent skills.
- `docs/harness`: harness standards, runtime expectations, and local machine
  assumptions.
- `scrap`: gitignored reference clone and experiment area.

## Commands

```bash
pnpm install
pnpm dev
pnpm dev:direct
pnpm dev:d3k
pnpm build
pnpm d3k:errors
pnpm d3k:logs
pnpm db:generate
pnpm db:migrate
pnpm db:studio
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test
pnpm runtime:setup
pnpm runtime:doctor
```

Vitest is the standard test runner for TypeScript and React code in this repo.
T3 Env is the standard for typed environment variable contracts.

## Harness Direction

The target local lifecycle is:

1. `pnpm bootstrap`: install dependencies and perform DB-free preparation.
2. `pnpm runtime:setup`: derive worktree-specific resources and write local
   runtime files.
3. `pnpm dev`: start the API, web app, and Drizzle Studio behind harness-named
   portless URLs such as `https://web.<workspace>.localhost`.
4. `pnpm dev:d3k`: start the same local services through dev3000 when agents
   need unified server, browser, network, and screenshot telemetry.
5. `pnpm runtime:doctor`: emit a redacted JSON report for env, resource,
   Postgres, app, and browser-readiness checks.
6. `pnpm ready`: compose setup plus verification into a one-command confidence
   path.

These commands form the initial contract and will deepen as the harness grows.

`pnpm dev:direct` starts the same services on the deterministic direct loopback
ports from `.harness/workspace.json`. Prefer the portless URLs for browser,
auth, cookie, and agent workflows; use direct URLs only for fallback diagnostics.

Start with [AGENTS.md](AGENTS.md), then read
[docs/harness/vision.md](docs/harness/vision.md) and
[docs/harness/worktree-runtime.md](docs/harness/worktree-runtime.md). Read
[docs/harness/api.md](docs/harness/api.md) before changing API or CLI
boundaries.
