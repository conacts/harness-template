# Repository Change Routing And Operating Contract

This document owns the detailed repository-wide reading routes and operating
rules for the TypeScript harness template. Start with the short root
[`AGENTS.md`](../../AGENTS.md) map, then use this contract to find the owning
document for the change and the complete rule set that applies.

## Change Routing

1. `README.md` for the repo shape and command surface.
2. `docs/harness/fresh-developer-setup.md` for first-checkout setup.
3. `docs/harness/vision.md` for the product direction.
4. `docs/harness/harness-quality.md` for the agent-readiness standard.
   Read `docs/harness/threat-model.md` before security-sensitive changes or
   package security reviews.
   Read `docs/harness/dependency-security.md` before dependency security
   reviews, dependency overrides, or advisory classification changes.
5. `docs/harness/artifact-workflow-kernel.md` before adding audit, documents,
   AI, evals, evidence, connector, or export primitives.
6. `docs/harness/audit.md` before adding audit events or changing audit
   persistence, metadata redaction, or lifecycle history behavior.
7. `docs/harness/transactional-lifecycle-process.md` before adding or moving
   transaction-aware lifecycle writes.
8. `docs/harness/actions.md` before adding product capability manifests,
   tool-linked action metadata, or journey coverage expectations.
   `docs/harness/tool-action-journey-closure.md` explains the closure loop
   linking action manifests, tool adapters, agent invocation, audit, and
   journey proof.
   Read `docs/harness/resource-links.md` before adding or changing durable
   cross-package resource identifiers, source pointers, or owner-validation
   behavior.
9. `docs/harness/documents.md` before changing document, version, parse-run,
   chunk, source-span, or parser behavior.
10. `docs/harness/ai.md` before changing AI operation, provider, model profile,
   prompt execution, recording, or replay behavior.
11. `docs/harness/evidence.md` before changing evidence claims, citations,
    support status, source links, or evidence audit behavior.
12. `docs/harness/connectors.md` before changing connector connections,
    provider adapters, sync jobs, cursors, external resources, artifact fetches,
    or connector materialization behavior.
13. `docs/harness/exports.md` before changing export artifact lifecycle,
    renderers, storage linkage, export audit behavior, or export API/action
    visibility.
14. `docs/ai/README.md` before changing AI chat, AI agents, UI message
   persistence, assistant turns, or agent execution primitives.
15. `docs/harness/feature-decision-guide.md` before deciding where a new
   feature, module, provider, workflow, or package belongs.
16. `docs/harness/generator-contract.md` before changing generator behavior or
    adding package, product-domain, scenario, example, tool, or workflow rails.
    Read `docs/harness/registry.md` before publishing or changing source
    registry items, packs, manifests, or installation fixtures.
    Read `docs/harness/distribution-governance.md` before changing repository
    visibility, licensing, catalog versions, releases, provenance, support,
    deprecation, rollback, or security-reporting policy.
    Read `docs/harness/repository-invariants.md` before changing workspace
    classification, distribution roles, registry eligibility, or invariant
    report behavior.
17. `docs/harness/product-domain-generator.md` before adding a product domain
    that needs package, API, journey, audit, and docs rails.
18. `docs/harness/architecture.md` for package layout, typed-core boundaries,
   error handling, and generator expectations. Read
   `docs/harness/structural-conventions.md` before changing `konsistent.json`
   or migrating a custom structural checker.
19. `docs/harness/worktree-runtime.md` before changing local runtime, env, DB,
   browser, auth, cookie, or resource provisioning behavior.
20. `docs/harness/cli.md` before changing CLI commands or output contracts.
    Read `docs/harness/project-rename.md` before changing project identity or
    the rename command boundary.
    Read `docs/harness/signoff.md` before changing local CI, git handoff hooks,
    commit-status publication, or cloud parity behavior.
21. `docs/harness/api.md` before changing API route, service, repository, or CLI
   integration boundaries.
22. `docs/harness/auth.md` before changing browser sessions, normalized product
   actors, organization-role permissions, or auth middleware.
    Read `docs/harness/api-keys.md` before changing API key or Better Auth API
    Key plugin behavior.
23. `docs/harness/testing.md` before adding or changing tests.
24. `docs/harness/examples.md` before adding example scenarios, resolved
    examples, or example materialization behavior.
25. `docs/harness/environment.md` before adding environment variables.
26. `docs/harness/email.md` before changing email templates or delivery code.
27. `docs/harness/payments.md` and `docs/harness/stripe-local.md` before
    changing Stripe or payment behavior.
28. `docs/harness/storage.md` before changing storage object metadata,
    lifecycle, ownership, or Blob-backed storage behavior.
29. `docs/harness/provider-services.md` before adding provider-backed local
    services.
30. `docs/harness/queues.md` before changing Vercel Queues topics, publishing,
    or consumer behavior.
31. `packages/feature-flags/README.md` before changing Vercel Flags,
    Flags Explorer, or toolbar behavior.
32. `packages/observability/README.md` before adding custom observability code.
33. `docs/harness/logger.md` before changing structured logging, local log
    drains, or logger framework adapters.
34. `docs/harness/codex-mcp.md` before adding repo-scoped Codex MCP servers.
35. `docs/harness/workflows.md` before changing workflow modules, workflow
    step IO, or workflow dependency services.
36. `docs/harness/agent-automation.md` before changing cron, workflow, or
    scheduled agent behavior.
37. `docs/automation/durable-handoffs.md` before running or changing unattended
    builder, responder, blocker, publication, or handoff behavior.
38. `docs/harness/linear.md` before creating, triaging, or automating Linear
    issues for this repository.
39. `docs/harness/deployment-support-policy.md` before adding or expanding a
    deployment target or changing environment capability ownership. Read
    `docs/harness/deployment.md` before changing Vercel deployment, project
    linking, or provider environment setup.
    Read `docs/harness/cs-box-deployments.md` before changing the `cs-box`
    application trigger, Dokploy control plane, or its boundary with Codex
    delivery automation.
40. `docs/harness/machine-requirements.md` when diagnosing local setup issues.
41. `docs/harness/effect.md` before introducing or migrating Effect-based
    internals.

## Operating Rules

- Prefer small, legible changes that strengthen the harness contract.
- Keep agent-facing knowledge in repo-local Markdown, tests, scripts, and typed
  code. Do not rely on chat history as the source of truth.
- Use Linear team `HAR` projects, issues, and relations as the source of truth
  for live scope, order, readiness, blockers, ownership, and completion. Keep
  repository docs focused on durable contracts rather than copied ticket
  queues. Read `docs/harness/linear.md` before creating, triaging, implementing,
  or automating issues.
- Treat [`conacts/codex-server`](https://github.com/conacts/codex-server) and
  its root `automations/` directory as the source of truth for future deployed
  Codex automation prompts and configuration. Keep repository-specific delivery
  policy here, do not copy the deployable catalog into this repository, and do
  not edit the frozen transition runtime installed on `cs-box` directly.
- Recurring repository maintenance automations should use the Linear Harness
  Automation Operations Ledger for material run findings and blocker
  transitions. GitHub issue #9 is an emergency fallback only while Linear is
  unavailable; GitHub otherwise owns branches, PRs, checks, and merge history.
- Before starting implementation, fetch remote refs and inspect open PRs and
  local worktrees for the same issue, PR head branch, or recorded work identity.
  Resume matching durable work instead of creating a duplicate branch or PR.
  Never modify a dirty, active, or ambiguously owned sibling worktree. Follow
  the resume-first procedure in `docs/automation/durable-handoffs.md`.
- Unless the user explicitly requests review-only, local-only, or no
  commit/push, every task authorized to change tracked files must make each
  coherent validated change durable: commit it, push it to the owned remote
  branch, and verify the remote SHA before claiming completion. Existing PR
  fixes belong on the PR head branch, not an unlinked side branch. Run broad
  checks and exact-head `pnpm signoff:ci` after the first durable push. Review
  and diagnosis tasks remain read-only; route accepted findings to a responder
  so the final head still receives independent review. If safe publication is
  blocked by failed focused checks, possible secrets, ambiguous scope, missing
  write access, or remote divergence, preserve the worktree and report the
  blocker without claiming completion. Never force-push merely to preserve
  work. Follow `docs/automation/durable-handoffs.md`.
- Directory-local `AGENTS.md` files add package-specific rules. Read the
  nearest one before editing files under that directory.
- Every local resource used by a worktree must be derivable, inspectable, and
  isolated from sibling worktrees.
- Never pull production environment variables into local worktrees. Use Vercel
  Development env for local provider tooling.
- Never connect MCP servers to production databases. Postgres MCP access is
  local-worktree only and must use the harness-generated `DATABASE_URL`.
- Use harness-generated portless URLs for local browser and API workflows.
  Treat `HARNESS_APP_URL` and `HARNESS_API_URL` as canonical application service
  URLs. Treat `HARNESS_EMAIL_URL` and `HARNESS_STUDIO_URL` as canonical local
  tooling URLs. Direct loopback URLs are fallback diagnostics, not the app
  contract.
- Use `pnpm db:setup` to provision and migrate the current worktree database
  before DB-dependent checks. Do not create per-worktree databases through
  ad hoc shell snippets or CI-only setup.
- If `pnpm db:setup` reports that local Postgres is unreachable, open Docker
  Desktop, wait for `docker info` to succeed, ensure the configured local
  Postgres container is running, and rerun `pnpm db:setup` before treating the
  database as a blocker.
- Fail loudly when required local runtime state or environment variables are
  missing. Do not silently fall back to shared resources.
- Use T3 Env for application and package environment contracts. Keep raw
  `process.env` reads inside the relevant `env.ts` file unless wiring the
  `runtimeEnvStrict`/`runtimeEnv` object for that contract.
- Do not commit local runtime files, generated env bundles, browser state,
  cookies, database dumps, or anything under `.repos/` or `.experiments/`
  except their tracked README files.
- Treat `.repos/` as the local checkout area for external reference
  repositories. Use `.experiments/` for disposable repository-specific
  scripts, package API trials, generated diagnostics, and lightweight learning
  applications. Ignored experiments do not replace durable tests, examples,
  docs, or operator commands; promote useful behavior before relying on it.
- Do not commit generated skill payloads under `.agents/skills/`. Keep
  `skills-lock.json` tracked and run `pnpm skills:install` to restore skills in
  a checkout.
- Treat `.agents/skills/` as refreshable installation output. A normal
  `pnpm skills:install` may replace those ignored payloads and refresh lock
  hashes from the tracked skill sources. Generated payload drift is not a
  delivery blocker. Commit `skills-lock.json` changes only when intentionally
  adding, removing, or updating a skill package, source, ref, or path, or when
  refreshing the baseline alongside a Skills CLI/tooling update.
- Use `pnpm` and Turbo for workspace commands.
- Run `pnpm workspace:check` after changing workspace package scripts,
  dependency versions, `pnpm-workspace.yaml`, `pnpm-lock.yaml`, `turbo.json`,
  or generator templates that create workspaces. The check includes the
  workspace script/Turbo contract, the root-versus-workspace TypeScript
  specifier contract, Sherif manifest consistency, and `pnpm dedupe --check`.
- Run `pnpm docs:check` after changing the README shape map or adding/removing
  top-level `apps/*` or `packages/*` workspaces.
- Run `pnpm generators:check` after changing generator internals, generator
  registrations, or generator templates. Use `pnpm generators:check:update`
  only when the generator output shape intentionally changes.
- Treat `Dockerfile.agent` as a machine-baseline specification for disposable
  agent shells. Do not turn it into the application runtime or make Docker a
  required local workflow without updating `docs/harness/machine-requirements.md`.
- Treat `pnpm runtime:setup`, `pnpm run doctor`, and `pnpm signoff:ci` as the
  canonical first-checkout and PR handoff commands. `pnpm signoff:ci` runs the
  source-owned `pnpm ci:pr` gate before signing the exact pushed commit. Use
  `pnpm verify` as the heavier DB/build/typecheck handoff gate when a change
  needs that coverage.
  Run `pnpm runtime:setup` directly because `pnpm setup` is pnpm's own setup
  command.
- Never open a draft pull request. Push the exact intended head, open the pull
  request ready for review, run `pnpm signoff:ci`, and require the successful
  `signoff/ci` status on that exact head before handoff or merge. Draft pull
  requests do not retain the canonical signoff evidence used by this
  repository.
- Keep `.codex/config.toml` tracked, secret-free, and disabled by default for
  optional provider MCP servers. Keep `.codex/.env.local` ignored. Run
  `pnpm codex:setup` in each worktree that needs repo-scoped MCP environment
  variables, and use `pnpm codex:start` when Codex should inherit those local
  variables. Provider MCP servers should default to disabled or prompt-gated
  unless they are safe for every trusted checkout.
- Use `pnpm gen product-domain` when adding a product slice that should own a
  package, API adapter, audit vocabulary, journey/e2e proof, and product docs.
  The generator creates rails, not final business logic or database schema. Read
  `docs/harness/generator-contract.md` and
  `docs/harness/product-domain-generator.md` before using or changing it.
- Use `pnpm gen package` when adding a new `packages/*` workspace. Pass
  `kind=incubator`, `kind=provider-shell`, or `kind=durable-primitive` when the
  intent is known. The durable generator encodes split service/repository
  seams, typed errors, tests, testing folders, local README, local `AGENTS.md`,
  and cleanup defaults for packages that own behavior. Provider shells stay
  plain until they own real provider operations. The generator contract defines
  which folders are generated now and which remain intentionally absent until
  real behavior exists.
- Use `pnpm gen workflow-module` when adding a new
  `packages/workflows/src/modules/*` workflow. The generated shape is the
  workflow module standard: schemas, Effect-backed workflow steps, starter
  service, tests, and root starter wiring. Do not add module-local workflow
  dependency services or layers until a workflow step owns real IO.
- Run `pnpm registry:sync` after changing a registry pilot package, then run
  `pnpm registry:validate` and `pnpm registry:check`. Package-local registry
  manifests are generated file inventories; package source remains canonical.
- Use `pnpm rename <project-name>` for project identity changes. Review
  `--dry-run` JSON first; do not replace the `@repo/*` scope, Git remote, ignored
  runtime state, or external Vercel project resources manually.
- Use `pnpm gen api-module` when adding a new app-owned
  `packages/api/src/modules/*` domain. The generated shape follows the workspaces
  standard: schemas, local errors, repository boundary, Effect-backed service,
  route-error mapping, OpenAPI routes, tests, local module `AGENTS.md`, and app
  wiring.
- Use `pnpm gen tool` when adding a product-owned AI SDK tool to an existing
  package. Generated tools live under `packages/<owner>/src/tools/`, import the
  `@repo/tools` primitive, include descriptor/direct-execution/AI-SDK-adapter
  tests, and do not create audit, queue, or tool-set scaffolding.
- Use package-local `src/actions.ts` files for durable product capability
  manifests. Add those package manifests to the root `actions.manifest.ts` and
  run `pnpm actions:check` after adding or changing public mutations, queries,
  workflows, system actions, or tool-linked actions.
- Keep harness runtime logic inside `packages/harness` unless there is a
  documented reason to split it.
- Use Lefthook for local git hooks. The root `pre-commit` hook formats staged
  files, runs Knip, and builds. Pull-request confidence belongs to explicit
  `pnpm signoff:ci`, not a duplicated pre-push hook.
- Root `pnpm dev` is the lifecycle-supervised API, app, and web entrypoint.
  Use `pnpm dev:all` only when React Email preview and Drizzle Studio are
  required. Inspect `pnpm logs` and `pnpm logs:errors` for structured evlog
  events from `.evlog/logs`, and use browser/computer control or committed
  browser automation for browser-facing investigation. Use `pnpm dev:cleanup`
  if an interrupted dev session leaves current-worktree service processes
  running.
- Use `pnpm start` for production-style local runs. It builds first, then starts
  only the API and web app on deterministic direct ports without portless or
  Drizzle Studio.
- Use Oxlint for linting through the root `pnpm lint` command and root
  `.oxlintrc.json` configuration. `pnpm lint` is the fast standard-rule loop
  and also runs the non-failing file line-count advisory for non-test files
  above 800 lines; use `pnpm file-lines:check:tests` when you explicitly want
  to include tests in that advisory. Keep `import/no-cycle` enabled so runtime
  dependency cycles fail the lint gate while type-only imports remain exempt.
  Use `pnpm lint:type-aware` for the slower Oxlint/tsgolint project-graph pass
  and `pnpm lint:all` for the full lint contract. `ci:pr`, `verify`, and
  exact-head signoff run `lint:all`. Both lint modes cap their current warning
  baselines so new warnings fail; lower those caps as findings are fixed and
  finish at zero. `packages/ui` is regenerated from shadcn/ui and AI Elements
  sources and is excluded from Oxlint; do not hand-edit generated UI solely to
  satisfy repository lint rules. Do not enable `--type-check` until its
  TypeScript 7 compatibility and compiler-ownership implications are
  deliberately accepted.
- Use Knip through `pnpm knip` when doing dependency, export, or dead-file
  cleanup. Keep `knip.json` focused on intentional workspace entrypoints and
  documented false positives.
- Use `pnpm konsistent:audit` for the narrow package action and lifecycle
  transaction structure documented in `docs/harness/structural-conventions.md`.
  Add a convention only when its complete cohort is path-identifiable and the
  same change deletes an equivalent custom proof or records a bounded pilot.
- Use `pnpm lint` after changing env access patterns; Oxlint owns the raw
  `process.env` guardrail. Use `pnpm architecture:check` after changing package
  boundaries, generator templates, transaction layout, audit writes, or
  capability folders. Use `pnpm invariants:check:strict` before completing a
  distribution phase or publishing registry fixtures. Use the
  `improve-codebase-architecture` skill at merge seams for subjective module
  depth and locality review.
- Use Oxfmt through `pnpm format` and `pnpm format:check`; keep formatter
  ignores centralized in the root `.oxfmtrc.json`.
- Use Vitest for TypeScript and React tests. Do not introduce Jest or another
  unit test runner without first documenting the reason.
- Use `packages/journeys` for cross-package e2e flows that exercise the running
  API and verify durable side effects across package boundaries. Keep product
  actions API-first, with direct DB access limited to setup, cleanup, and
  side-effect verification that has no API surface yet.
- For browser-facing Linear work, use computer/browser control against
  worktree-specific canonical URLs during implementation, then add committed
  automated browser proof for load-bearing flows. Exploratory browser evidence
  does not replace unit, integration, API/journey, or browser e2e coverage named
  by the issue.
- Keep API route behavior in `packages/api`. `apps/api` should stay a thin
  process shell for environment validation and server startup.
- Treat `packages/workspaces` plus `packages/api/src/modules/workspaces` as the
  golden-standard app-owned domain split. Future durable domains should keep
  typed service/repository/audit/queue behavior in their owning package and keep
  API modules as thin Hono/OpenAPI adapters unless a repo doc explains the
  exception.
- Use `packages/audit` for product-visible lifecycle history. Audit writes are
  not best-effort; services that require audit should fail loudly when audit
  recording fails, and tests should prove the audit event is emitted.
- Use package-local `src/audit/` and `src/queues/` folders only when a package
  owns real audit or queue behavior. Keep audit action helpers, queue payloads,
  publishers, and handlers there instead of inlining generic audit or queue
  payload plumbing in service methods. Do not add empty capability folders.
- Use Effect as the default internal execution model for non-trivial package
  behavior. Run Effects only at framework, process, CLI, or compatibility
  boundaries. Do not introduce a separate Result library unless a repo doc
  explicitly justifies a deliberate public plain-value contract.
- Keep provider packages plain while they only expose environment contracts,
  constants, templates, or SDK client factories. Introduce `EmailService`,
  `PaymentsService`, `StorageService`, or another Effect-backed provider
  service only when the package owns real send, checkout, upload, delete,
  verification, or remote API behavior with typed failures.
- Keep CLI behavior in `apps/cli` API-first. CLI commands should call the
  running API and return JSON by default; do not import database repositories
  into CLI runtime commands.
- Keep API key creation, listing, and revocation local to `packages/auth/server`
  unless a properly authenticated product route exists. Do not add
  unauthenticated HTTP endpoints for raw credential management.
- Keep Better Auth configuration and auth policy in `packages/auth`. Do not
  parse API key headers or session cookies in downstream packages.
- Keep Drizzle schema, migrations, and database client code inside
  `packages/db`.
- Transactional functions belong to the package that owns the single product
  state transition being made authoritative. Keep boring persistence queries in
  repository modules. Keep transaction runners in `service/transactions/` next
  to the service logic that decides when a transaction is required. Audit,
  outbox, and ledger writes follow the owning transition and do not decide
  ownership. Read `docs/harness/transactional-lifecycle-process.md` before
  applying this structure to another package.
- Keep durable document, version, parse-run, chunk, and source-span behavior
  inside `packages/documents`. Product packages should compose documents rather
  than encode document persistence themselves.
- Keep durable claim, citation, support-status, and source-link behavior inside
  `packages/evidence`. Product packages should create product-specific claims
  and compose evidence rather than duplicating citation persistence.
- Use `organization` for tenant, auth, membership, permission, audit, and
  billing boundaries. Use `workspace` for an app-owned work container inside an
  organization; do not blur the two concepts.
- Add module-local `flows.md` Mermaid diagrams when a module coordinates
  multiple packages, provider calls, audit events, queues, workflows, or state
  transitions. Do not add flow files for simple CRUD unless the diagram
  clarifies a real boundary.
- Keep domain and package-specific errors co-located with their owner. API wire
  errors live in `packages/api`; package errors belong in that package's
  `src/errors.ts` or the relevant `src/modules/*/errors.ts`. Do not create a
  centralized error package until duplication proves a small shared primitive is
  needed.
- Treat `../coldets-v2` as a reference implementation, not as the template
  contract. Generalize useful ideas before porting them here.

## When Adding Harness Behavior

- Define the operator command first.
- Make the command idempotent.
- Emit machine-readable diagnostics for agents.
- Redact secrets in command output.
- Add focused tests around deterministic naming, env resolution, and resource
  isolation.
- Update the relevant doc in `docs/harness/` in the same change.
