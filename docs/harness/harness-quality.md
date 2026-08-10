# Agent Harness Quality Standard

This document defines what "agent-ready" means for this template. It distills
the scratch harness rubric into the durable repository standard.

The standard is execution-first. A harness is not strong because it has many
docs; it is strong when a new agent can understand the repo, start it, make a
bounded change, verify the change, avoid unsafe side effects, and produce a
reviewable PR without hidden human context.

## Core Acceptance Path

From a clean checkout with the baseline machine requirements installed, this
path must work:

```bash
corepack enable
pnpm bootstrap
pnpm db:setup
pnpm dev
git push --set-upstream origin HEAD
pnpm signoff:ci
```

`pnpm bootstrap` is the canonical clean-checkout boundary. Its mechanically
enforced order installs the frozen lockfile, restores pinned skills, prepares
the private root env without replacing operator values, derives DB-free
worktree runtime state, and builds. It must be fail-fast, idempotent, and safe
to run twice. Database creation and migration begin only at `pnpm db:setup`.

`pnpm ci:pr` is the fast source-owned check list, and `pnpm signoff:ci` is the
pull-request handoff gate after the branch is pushed. Pair it with targeted DB
or e2e checks for persistence and running API changes. `pnpm verify` is the
heavier DB/build/typecheck handoff gate, and `pnpm dev` is the normal local
runtime gate. If these paths fail on a correctly prepared machine, the harness
is not healthy.

The acceptance path must not require production credentials. Local work uses
Vercel Development env, local Postgres, worktree-derived runtime files, and
provider sandboxes or emulators only when a feature explicitly needs them.

## Executable Harness Pieces

Each harness artifact has a specific job:

| Artifact | Responsibility |
| --- | --- |
| `AGENTS.md` | Root behavior contract and first map for agents. |
| Nested `AGENTS.md` files | Directory-local boundaries for high-risk apps and packages. |
| `Dockerfile.agent` | Buildable machine-baseline documentation for disposable agent shells. |
| `.env.example` and app `.env.example` files | Configuration schema and safe local defaults. |
| `packages/harness` | Runtime derivation, resource isolation, diagnostics, and operator commands. |
| `turbo.json` | Task graph, task cache behavior, persistent dev tasks, and output declarations. |
| `scripts/check-workspace-contract.mjs` and `pnpm workspace:check` | Mechanical clean-bootstrap order, DB-free runtime boundary, package-script, Turbo task, Sherif manifest-consistency, and lockfile-deduplication gate. |
| `scripts/check-architecture-contract.mjs` | Mechanical package-boundary, capability-folder, and env-read drift check. |
| `konsistent.json` and `pnpm konsistent:audit` | Path-identifiable package action and lifecycle transaction structure, with machine-readable diagnostics and seeded drift fixtures. |
| `repository.classification.json`, `pnpm invariants:report`, and invariant checks | Declared distribution intent, source-derived workspace shape, selected low-ambiguity enforcement, and a zero-finding strict handoff gate. |
| Package-local `registry.json` files and root registry checks | Canonical-source inventories, schema validation, and disposable source-install proof without duplicated mirrors or overwrite. |
| `pnpm rename` and `pnpm rename:check` | Supported project-identity customization plus a disposable renamed-checkout proof. |
| `packages/harness/src/signoff.ts` and root signoff scripts | Pinned local-CI setup, safe preflight, canonical checks, and exact-SHA status publication. |
| `.github/workflows/ci.yml` | Manually triggered parity execution of the canonical PR gate. |
| `.github/pull_request_template.md` | Review shape for summary, verification, risk, env, and generated changes. |
| Linear team `HAR` projects, issues, relations, and delivery documents | Live scope, order, readiness, blockers, ownership, acceptance, and completion evidence. |
| `docs/harness/*` | Durable decisions, setup details, and package-boundary guidance. |

Do not duplicate these responsibilities in new ad hoc scripts or docs. Improve
the owning artifact instead.

## Quality Rubric

Score each area from 0 to 5:

- `5`: excellent; agent-ready.
- `4`: good; minor friction.
- `3`: usable; meaningful gaps.
- `2`: fragile; agent can work only with human help.
- `1`: mostly missing.
- `0`: absent or misleading.

Final score:

- `90-100`: world-class agent harness.
- `75-89`: strong.
- `60-74`: usable but not agent-native.
- `40-59`: fragile.
- `0-39`: hostile to agents.

### 1. Clean Checkout Bootstrap

Expected:

- pinned package manager through `packageManager`;
- deterministic lockfile;
- documented global tools or `Dockerfile.agent` coverage;
- one canonical `pnpm bootstrap` path with frozen install, pinned skill restore,
  private root env preparation, DB-free runtime derivation, and build in an
  enforced order;
- an idempotent bootstrap that is safe to run twice;
- explicit `pnpm runtime:setup`, `pnpm db:setup`, and `pnpm run doctor`
  boundaries;
- safe `.env.example` files;
- no production credentials for local development.

Red flags:

- setup depends on production SaaS;
- bootstrap requires undocumented command order;
- agents must ask a human for ordinary local env.

### 2. One-Command Verification

Expected:

- `pnpm verify` runs the heavier local confidence path;
- workspace contract check, including manifest consistency and lockfile
  deduplication;
- architecture contract check;
- source-registry manifest and schema validation;
- database setup and migrations;
- OpenAPI drift check;
- format, lint, typecheck, build, and tests;
- no required live third-party side effects.

Red flags:

- cloud parity and local verification disagree;
- tests pass but the app cannot build;
- API contracts or generated files drift outside verification.

### 3. Turborepo Task Graph

Expected:

- consistent task names where workspaces own that behavior;
- correct `dependsOn`, cache, outputs, and persistent settings;
- package-level commands work independently;
- agents can run scoped feedback with Turbo filters;
- `pnpm workspace:check` catches script, task, manifest, and dedupable-lockfile
  drift.

Red flags:

- behavior exists only at the root;
- build outputs are not declared;
- dev or long-running tasks are cacheable.

### 4. Reproducible Runtime

Expected:

- worktree-specific env, database, service URLs, browser paths, and future
  resource names;
- local Postgres support through `HARNESS_POSTGRES_URL`;
- explicit setup, doctor, dev, cleanup, and production-style start commands;
- no silent fallback to shared resources.

Red flags:

- tests mutate shared developer state;
- webhook or provider tests require public tunnels by default;
- database state cannot be recreated or diagnosed.

### 5. Agent Instructions

Expected:

- short root `AGENTS.md` map;
- local `AGENTS.md` files for high-risk boundaries;
- clear forbidden shortcuts;
- clear verification expectations;
- links to durable docs instead of chat-history assumptions.

Red flags:

- instructions are motivational rather than operational;
- package boundaries are vague;
- agents cannot tell where new behavior belongs.

### 6. Documentation Map

Expected:

- `README.md` explains repo shape and command surface;
- `docs/harness/fresh-developer-setup.md` is the first-checkout path;
- `docs/harness/architecture.md` explains layers, error model, generators, and
  local agent rules;
- package-specific docs exist only where they carry durable guidance.
- live delivery order exists in Linear instead of being copied into repository
  documentation.

Red flags:

- docs contradict scripts;
- retired systems remain in the map;
- important rules only exist in temporary notes.

### 7. Boundary Enforcement

Expected:

- apps stay thin;
- domain behavior lives in packages;
- `packages/api` is the API choke point;
- `packages/auth` owns Better Auth and API key policy;
- `packages/db` owns schema and migrations;
- package exports and Knip reduce accidental deep dependencies.
- `pnpm architecture:check` catches mechanical boundary drift that should not
  rely on code review.

Red flags:

- UI or CLI imports DB repositories directly;
- provider-specific logic leaks across unrelated packages;
- app-owned domains bypass the workspaces module standard.
- capability folders exist as placeholders rather than owning real behavior.

### 8. Test Harness Depth

Expected:

- unit, integration, and e2e conventions through Vitest;
- package-local builders, factories, and scenario helpers where useful;
- API authorization and provider boundary tests;
- deterministic local resources for DB-dependent tests.
- disposable registry and renamed-checkout fixtures for distribution-sensitive
  behavior.
- computer/browser exploration for browser-facing changes and committed
  automated browser proof for load-bearing application flows.

Red flags:

- only happy paths are tested;
- tests require production or shared external state;
- fixtures are copied ad hoc instead of owned by a package.

### 9. Database And Migration Harness

Expected:

- schema and migrations live in `packages/db`;
- `pnpm db:setup`, `pnpm db:generate`, `pnpm db:migrate`, and `pnpm db:studio`;
- generated migrations are reviewed;
- destructive DB helpers are local/test only.

Red flags:

- manual SQL steps are required;
- app modules own schema changes;
- test data writes to a shared database.

### 10. External Provider Harness

Expected:

- provider env belongs to the consuming app/package;
- provider packages stay plain until they own real operations;
- provider operations get typed failures and tests before they are product
  paths;
- local provider work uses development credentials, emulators, or sandboxes.

Red flags:

- tests send real email, payments, or storage mutations unintentionally;
- provider secrets are required for default verification;
- public provider IDs leak into internal domain models without purpose.

### 11. CI Parity

Expected:

- CI installs from the lockfile;
- the root `ci:pr` script is the only fast check definition;
- local handoffs push first, then use `pnpm signoff:ci` plus targeted DB/e2e
  checks by default;
- cloud parity is manual and invokes `pnpm ci:pr` without restating its steps;
- `pnpm verify` remains the heavier local handoff gate for DB setup, build,
  lint, typecheck, and standard tests when broad coverage is needed;
- CI has no hidden production-only secrets;
- local failures reproduce CI failures.

Red flags:

- CI has undocumented extra checks;
- local passes while CI fails because the setup path is different;
- CI relies on production env.

### 12. Observability And Debugging

Expected:

- `pnpm run doctor` for structured diagnostics, and
  `pnpm --silent run doctor` for raw JSON parsing;
- structured evlog files for application events and supported browser tooling
  for console, network, interaction, and screenshot evidence;
- clear command failures with redacted secrets;
- Vercel Observability as the hosted baseline.

Red flags:

- scripts swallow underlying failures;
- logs include secrets;
- agents must scrape random process output before using documented commands.

### 13. Agent PR Workflow

Expected:

- PR template asks for summary, verification, risk, migrations, env variables,
  generated changes, and screenshots when relevant;
- changes stay scoped;
- generated code and contracts are reviewed by tests;
- large refactors are split when possible.

Red flags:

- no review template;
- opportunistic refactors hide feature changes;
- verification is omitted or vague.

### 14. Security Posture

Expected:

- ignored local secrets;
- API key hashing and auth boundary tests;
- webhook or queue callback validation where providers require it;
- no production env pulls in local worktrees;
- no production database MCP access.

Red flags:

- plaintext credentials in code, docs, logs, or generated manifests;
- signature verification disabled for convenience;
- auth checks are scattered across packages.

## Audit Output Format

When grading the repo, return:

```md
# Repository Harness Grade

## Final Score

__ / 100

## Verdict

World-class agent harness | Strong | Usable but not agent-native | Fragile | Hostile to agents

## Top Strengths

1.
2.
3.

## Top Gaps

1.
2.
3.

## Highest-Leverage Fixes

### Fix 1

- Problem:
- Why it matters:
- Exact files to change:
- Acceptance test:

## Clean Checkout Result

- Commands attempted:
- Result:
- Missing commands:
- Stale or contradictory docs:
- Security risks:
- Recommended next PR:
```

## Current Intentional Gaps

These are known gaps, not accidental omissions:

- No devcontainer yet. `Dockerfile.agent` is the current executable machine
  baseline; add a devcontainer only when we want it to become a supported
  first-class workflow.
- No `justfile` or Taskfile. Root `pnpm` scripts are the command surface until
  the command menu becomes too dense.
- No Docker Compose orchestration yet. The root Dockerfile provides independent
  production runtime images, while local development continues to expect host
  portless and a reachable Postgres-compatible database.
- No broad provider emulation layer. Add emulators only when a provider path
  owns meaningful behavior that needs local tests.
- No hosted registry, automatic upgrade/uninstall receipts, or `@repo/*` scope
  rename yet. The current contract covers source installation and project
  identity only; add lifecycle or scope behavior as separately verified work.
- No compliance or policy package. If a future product needs compliance rules,
  introduce a domain-specific safety harness and wire it into `pnpm verify`.

Any change that closes one of these gaps should update this document and the
owning harness doc in the same PR.
