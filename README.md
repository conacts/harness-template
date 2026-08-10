# harness-template

A TypeScript starter repository for agent-built applications.

This repository is private during active development. Access is limited to
authorized maintainers, contributors, and internal consumers. The source is
proprietary and not open source; root, workspace, and registry metadata use the
[`UNLICENSED`](LICENSE) marker. That marker is not a customer source-use license
and does not authorize external source delivery. Customer source delivery
requires an executed agreement plus a recorded managed, customized, or ejected
ownership mode. See
[`docs/harness/distribution-governance.md`](docs/harness/distribution-governance.md)
for versioning, release, support, provenance, and rollback policy, and
[`SECURITY.md`](SECURITY.md) for internal security reporting.

The template is optimized around one core runtime idea: every worktree must be
able to derive its own local resources so agents can build, test, browse, and
debug in parallel without sharing mutable application state.

This checkout is the full product-shaped reference variant. Future consumers
may install smaller source-owned capabilities and curated packs without adopting
the entire reference product. See
[`docs/harness/template-distribution.md`](docs/harness/template-distribution.md)
for the distribution roles and delivery contract.

The current distribution-readiness baseline includes complete action-surface
coverage, receipt-driven example materialization and cleanup, classification of
all 40 workspaces, a zero-finding strict invariant gate, a shadcn-compatible
source-registry pilot, and an idempotent project rename command. See
[`docs/harness/hardening-queue.md`](docs/harness/hardening-queue.md) for that
completed baseline.

Linear team `HAR` is the live delivery source of truth. The
[Customer Software Factory initiative](https://linear.app/coldets/initiative/customer-software-factory-2d2bf20ca544)
groups the generic foundation, harness contract, and customer-factory project
lanes behind one release and terminal blocker graph. Repository docs define
durable contracts and intentionally do not copy the live ticket order. Read
[`docs/harness/linear.md`](docs/harness/linear.md) before triage or delivery
work and
[`docs/automation/program-control.md`](docs/automation/program-control.md)
before changing initiative, release, or terminal-path automation.

## Current Shape

- `apps/api`: Hono API surface.
- `apps/app`: Next.js product application shell.
- `apps/cli`: agent-friendly smoke-test CLI for the API and harness.
- `apps/email`: React Email preview surface.
- `apps/studio`: Drizzle Studio dev surface.
- `apps/web`: Next.js marketing and docs shell.
- `packages/access`: shared authorization decision vocabulary and policy layer.
- `packages/analytics`: PostHog, Vercel Analytics, and Google Analytics helpers.
- `packages/actions`: declarative product capability manifests and future
  coverage checks for API, CLI, SDK, harness, tool, audit, and journey surfaces.
- `packages/agents`: durable delegated-work ledger for agent profiles, runs,
  steps, tool invocations, approvals, artifacts, and AI SDK runtime adapters.
- `packages/ai`: sanctioned AI operation layer, runtime mode contract, and
  operation vocabulary.
- `packages/api`: shared Hono app, middleware, OpenAPI routes, and API
  adapters.
- `packages/api-client`: generated OpenAPI contract types for local clients.
- `packages/audit`: append-only audit event contracts, service, repository,
  redaction, and test helpers.
- `packages/auth`: Better Auth server config, API key and organization policy,
  and normalized browser/API product actors.
- `packages/chat`: durable AI chat transcript ledger, message parts, citations,
  stream lifecycle, and Chat SDK boundary.
- `packages/connectors`: stage-0 ingestion foundation for external provider
  connections, sync jobs, external resources, fetched artifacts, and future
  storage/document materialization.
- `packages/cron`: typed Vercel Cron job definitions.
- `packages/db`: Drizzle schema, migrations, and database client.
- `packages/examples`: provider-free resolved-example graph contracts, a
  closed executable example catalog, and guarded local/development
  artifact-workflow/reference-organization composition.
- `packages/deployment`: local, self-hosted, and Vercel runtime classification,
  deployment URL resolution helpers, and Dokploy topology contract tests.
- `packages/documents`: document, version, parse-run, chunk, and source-span
  records for artifact workflows.
- `packages/email`: React Email templates plus typed local-capture and opt-in
  Resend delivery services.
- `packages/evidence`: durable claim, citation, support-status, and source
  bundle records for evidence-backed outputs.
- `packages/exports`: export artifact lifecycle records for stored,
  auditable JSON and Markdown customer-facing deliverables.
- `packages/feature-flags`: Vercel Flags definitions, access helpers, and
  toolbar wiring.
- `packages/harness`: single home for harness runtime logic and CLI commands.
- `packages/journeys`: cross-package e2e fixtures, steps, flows, and API-backed
  product journeys.
- `packages/logger`: evlog-backed structured operational logging helpers,
  local drains, and framework adapters.
- `packages/next-config`: shared Next.js configuration defaults.
- `packages/observability`: repository stance for Vercel Observability.
- `packages/payments`: Stripe env contract and server-side SDK helpers.
- `packages/queues`: Vercel Queues event envelope, topic, publisher, and
  consumer helpers.
- `packages/seo`: Next metadata and JSON-LD helpers.
- `packages/storage`: Vercel Blob helpers and managed storage-object metadata.
- `packages/tools`: AI SDK-aligned tool descriptors, permission metadata,
  direct execution, and adapter helpers.
- `packages/typescript-config`: shared TypeScript configuration.
- `packages/ui`: shared shadcn/ui component package.
- `packages/vitest-config`: shared Vitest config presets.
- `packages/workflows`: Vercel Workflow definitions and starter helpers.
- `packages/workspaces`: organization-scoped workspace service, repository,
  audit, queue, and test helpers.
- `knip.json`: unused-file, unused-export, and dependency hygiene checks.
- `konsistent.json`: narrow structural conventions for package action manifests
  and lifecycle transaction modules. See
  [`docs/harness/structural-conventions.md`](docs/harness/structural-conventions.md).
- `.oxlintrc.json`: root Oxlint configuration. `pnpm lint` is the fast
  standard-rule loop; `pnpm lint:all` adds the type-aware oxlint-tsgolint pass
  used by full verification and exact-head signoff.
- `package.json`: Sherif workspace-manifest consistency and the canonical
  `pnpm dedupe --check` wiring through `pnpm workspace:check`.
- `lefthook.yml`: local git hook configuration.
- `lint-staged.config.mjs`: staged-file formatting configuration.
- `skills-lock.json`: repository-pinned agent skill manifest. Restore installed
  skill files with `pnpm skills:install`; `.agents/skills/` is generated local
  state.
- `docs/harness`: harness standards, runtime expectations, and local machine
  assumptions. Start with `docs/harness/harness-quality.md` when evaluating
  whether the template is agent-ready.
- `docs/production-checklist.md`: production launch checklist adapted from
  Vercel's guidance.
- `deploy/dokploy`: Git-owned LAN/VPN staging Compose topology, non-secret
  environment schema, and operator runbook. Postgres remains a separately
  managed Dokploy database.
- `Dockerfile.agent`: optional buildable machine baseline for agent shell
  tooling. It documents expected tools and is not the app runtime.
- `Dockerfile`: root-context multi-stage application build with independent
  `migration`, `api`, `app`, and `web` targets for self-hosted staging. The
  [cs-box deployment control-plane](docs/harness/cs-box-deployments.md)
  documents the current host state and intended `main` deployment trigger.
- `.repos`: gitignored external repository checkouts used for local source
  inspection and comparison.
- `.experiments`: gitignored one-off scripts, package API trials, temporary
  reports, and lightweight learning applications.

## Commands

```bash
corepack enable
pnpm bootstrap
pnpm codex:setup
# Optional: start Codex with .codex/.env.local loaded for repo MCP servers
pnpm codex:start
pnpm container:build
pnpm runtime:setup
pnpm run doctor
pnpm runtime:smoke:loopback
pnpm cli health
pnpm cli ready
pnpm cli identity
pnpm cli doctor
pnpm cli api-keys context --key <key>
pnpm cli documents create --api-key org_test_... --organization-id org_123 --title "Security Policy"
pnpm cli documents parse-text-version --api-key org_test_... --document-version-id docver_123 --organization-id org_123 --content-text "Plain text source."
pnpm cli exports create --api-key org_test_... --organization-id org_123 --source-resource-type evidence_claim --source-resource-id eclaim_123 --title "Evidence Packet" --format markdown --body "## Summary"
pnpm cli exports get --api-key org_test_... --organization-id org_123 --export-id export_123
pnpm examples:materialize --run-id local-demo
# Pass the emitted `.data` receipt JSON back to the cleanup command.
pnpm examples:cleanup --receipt-json '<receipt-data-json>'
# Browser-ready local actors require both the password env and explicit opt-in.
HARNESS_REFERENCE_ORGANIZATION_PASSWORD='<local-only-password>' pnpm cli examples materialize-reference-organization --allow-local-password --run-id local-demo
pnpm cli examples cleanup-reference-organization --receipt-json '<receipt-data-json>'
pnpm dev
pnpm dev:all
pnpm dev:services
pnpm dev:cleanup
pnpm dev:direct
pnpm build
pnpm start
pnpm db:setup
pnpm storage:repair --owner-type organization --organization-id org_123 --storage-object-id obj_123
pnpm db:generate
pnpm db:migrate
pnpm db:studio
pnpm lint
pnpm lint:type-aware
pnpm lint:all
pnpm knip
pnpm konsistent:validate
pnpm konsistent:audit
pnpm manifests:check
pnpm actions:check
pnpm docs:check
pnpm generators:check
pnpm logs
pnpm logs:errors
pnpm openapi:generate
pnpm openapi:check
pnpm gen
pnpm format:staged
pnpm format:check
pnpm --silent change:plan --base origin/main
pnpm change:check --base origin/main
pnpm ci:pr
pnpm signoff:setup
pnpm signoff:setup --check
pnpm signoff:ci
pnpm signoff:status
pnpm typecheck
pnpm test
pnpm test:e2e
pnpm test:unit
pnpm test:int
pnpm invariants:report
pnpm invariants:check
pnpm invariants:check:strict
pnpm distribution:check
pnpm registry:sync
pnpm registry:validate
pnpm registry:check
pnpm repo:health
pnpm repo:health:benchmark
pnpm security:advisories
pnpm rename "Acme Platform" --dry-run
pnpm workspace:check
pnpm verify
pnpm verify:full
pnpm runtime:setup
pnpm runtime:doctor
pnpm vercel:link:app
pnpm vercel:link:api
pnpm vercel:link:web
pnpm vercel:env:ls:app
pnpm vercel:env:ls:api
pnpm vercel:env:ls:web
pnpm vercel:env:pull:app
pnpm vercel:env:pull:api
pnpm vercel:env:pull:web
```

Repository-owned delivery policy lives under `docs/automation`. The deployable
automation catalog and its server runtime live in
[`conacts/codex-server`](https://github.com/conacts/codex-server); do not copy
that catalog into this repository or edit the installed transition runtime on
`cs-box` directly. The
[cs-box deployment control-plane](docs/harness/cs-box-deployments.md) documents
the source and runtime boundary.

Vitest is the standard test runner for TypeScript and React code in this repo.
T3 Env is the standard for typed environment variable contracts.
Effect is the standard internal model for non-trivial typed failures,
orchestration, resource ownership, and deterministic runtime behavior.
Tracked `.env.example` files document expected values. Local `.env.local`
files are private and ignored at every workspace level.

## Harness Direction

The target local lifecycle is:

1. `pnpm bootstrap`: install frozen dependencies, restore pinned skills,
   prepare the private root env without overwriting operator values, derive
   worktree-specific runtime files, and build. The command is DB-free,
   fail-fast, idempotent, and safe to run twice.
2. `pnpm runtime:setup`: rerun only when root harness env, resource config, or
   generated runtime state changes. It remains DB-free and is already included
   in `pnpm bootstrap`.
3. `pnpm db:setup`: create the isolated local worktree database if missing and
   apply migrations.
4. `pnpm dev`: start one lifecycle supervisor that launches the API, product
   app, and marketing web app behind
   harness-named portless URLs such as
   `http://app.<workspace>.localhost:<portless-proxy-port>` and
   `http://web.<workspace>.localhost:<portless-proxy-port>`. The proxy port
   and route state are leased per worktree. Package service scripts own these
   portless registrations so project-level aliases such as
   `http://harness-template-<hash>.localhost:<portless-proxy-port>` do not appear in the route list.
   The supervisor isolates the service process group, forwards Ctrl-C, enforces
   bounded memory and PostCSS worker limits, and always runs current-worktree
   cleanup before exiting.
   Use `pnpm portless:list` to inspect the current worktree's isolated routes.
5. `pnpm dev:all`: opt into the full stack, adding React Email preview and
   Drizzle Studio when work specifically needs those tools.
6. `pnpm dev:services`: start the lightweight portless service set without the
   lifecycle wrapper when debugging the supervisor itself. Use
   `pnpm dev:services:all` for the full stack.
7. `pnpm dev:cleanup`: stop current-worktree portless service processes after
   an interrupted dev session.
8. `pnpm run doctor`: emit a redacted JSON report for env, resource, Postgres,
   migration, portless, app, and browser-readiness checks.
9. `pnpm signoff:setup --check`: verify the reviewed local-CI extension
   revision. Run `pnpm signoff:setup` once per machine when it is missing.
10. Targeted DB or e2e checks: run package-specific `test:int`, `test:e2e`, or
   journey checks when the change touches persistence or running API flows.
11. Commit and push the pull-request branch, then run `pnpm signoff:ci`. It
    executes the source-owned `pnpm ci:pr` gate and publishes `signoff/ci` for
    the exact pushed SHA.
12. `pnpm verify`: run the heavier DB/build/typecheck handoff gate when a change
    needs broad local coverage.
13. `pnpm verify:full`: run `pnpm verify` plus API e2e tests.

These commands form the initial contract and will deepen as the harness grows.

Local Portless URLs use HTTP by default, avoiding certificate installation and
CA-readiness pauses. HTTPS remains an explicit global opt-in through
`portless.protocol` in `harness.config.ts`; per-service protocol overrides are
rejected so canonical URLs and proxy mode cannot drift.

See [`docs/harness/signoff.md`](docs/harness/signoff.md) for the local CI
contract, safety checks, pinned revision, and GitHub enforcement boundary. The
tracked cloud workflow is manual parity only and calls the same `pnpm ci:pr`
source instead of duplicating its steps.

If local Postgres is unreachable, `pnpm db:setup` prints the redacted URL it
tried and recommended fixes. `pnpm run doctor` exposes the same guidance as
machine-readable `postgres.recommendedFix` entries. Machines that run Postgres
on a non-default local port should set `HARNESS_POSTGRES_URL` in root
`.env.local`.

`pnpm runtime:setup` and `pnpm runtime:doctor` are explicit harness-owned
commands. Use `pnpm runtime:setup`, not `pnpm setup`, because `pnpm setup` is
pnpm's own setup command. Use `pnpm run doctor`, not `pnpm doctor`, because
`pnpm doctor` is pnpm's own diagnostic command and does not invoke this repo's
script. Use `pnpm --silent run doctor` when an agent needs raw JSON without
pnpm script headers.

`pnpm start` builds the workspace, then starts only the API, product app, and
marketing web app in a production-style local run on deterministic direct
loopback ports. It does not start portless, React Email, or Drizzle Studio.

`pnpm dev:direct` starts the same lightweight services on deterministic direct
loopback ports from `.harness/workspace.json`, without portless. Prefer the
supervised portless path for normal browser, auth, cookie, and agent workflows;
use direct URLs only for fallback diagnostics. Use `pnpm dev:direct:all` to
include React Email and Drizzle Studio.

Start with [AGENTS.md](AGENTS.md). For a new checkout, follow
[docs/harness/fresh-developer-setup.md](docs/harness/fresh-developer-setup.md).
Then read
[docs/harness/vision.md](docs/harness/vision.md) and
[docs/harness/repository-invariants.md](docs/harness/repository-invariants.md)
before changing package classification or distribution roles, then read
[docs/harness/registry.md](docs/harness/registry.md) before changing source
registry items. Use
[docs/harness/project-rename.md](docs/harness/project-rename.md) for supported
project identity changes. Read
[docs/harness/worktree-runtime.md](docs/harness/worktree-runtime.md). Read
[docs/harness/dependency-security.md](docs/harness/dependency-security.md)
before dependency security reviews, overrides, or advisory classification.
Read
[docs/harness/api.md](docs/harness/api.md) before changing API or CLI
boundaries. Read
[docs/harness/documents.md](docs/harness/documents.md) before changing
document, version, parse-run, chunk, source-span, or parser behavior. Read
[docs/harness/ai.md](docs/harness/ai.md) before changing AI operation,
provider, model profile, prompt execution, recording, or replay behavior. Read
[docs/harness/storage.md](docs/harness/storage.md) before changing storage
object metadata, lifecycle, ownership, or Blob-backed storage behavior. Read
[docs/harness/connectors.md](docs/harness/connectors.md) before changing
connector connections, provider adapters, sync jobs, cursors, external
resources, artifact fetches, or connector materialization behavior. Read
[docs/harness/effect.md](docs/harness/effect.md) before introducing or
migrating Effect-based internals. Read
[docs/harness/vercel-marketplace.md](docs/harness/vercel-marketplace.md) before
adding or renaming provider-backed environment variables. Read
[docs/harness/deployment.md](docs/harness/deployment.md) before changing
Vercel project linking or deployment setup. Read
[docs/harness/codex-mcp.md](docs/harness/codex-mcp.md) before adding
repo-scoped Codex MCP servers.
