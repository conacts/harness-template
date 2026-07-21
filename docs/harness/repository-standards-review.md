# Repository Standards Review

> Historical snapshot: this review was completed on 2026-05-27. Its detailed
> observations and issue references preserve the reasoning at that review
> seam; they are not a current status dashboard. Use
> `pnpm invariants:report`, `pnpm invariants:check:strict`,
> `pnpm actions:check`, `pnpm openapi:check`, and Linear team `HAR` for current
> repository state. Confirm any finding against current code before acting.

This document is the running checklist for repository-wide concept propagation.
Use it when scanning packages and apps for places where a standard exists in one
part of the codebase but has not been carried through every relevant surface.

The goal is not to make every package identical. The goal is to make each package
explicit about which standards apply, which ones are intentionally absent, and
which gaps should become GitHub issues.

## How To Use This Document

For each package or app:

1. Read the nearest `AGENTS.md`, package README, and relevant `docs/harness/*`
   contract.
2. Identify the concepts the package owns: durable state, provider calls,
   actions, audit, access, queues, workflows, CLI/API surfaces, tools, journeys,
   examples, or harness runtime behavior.
3. Compare the implementation against the standards below.
4. Record the result in the scan ledger.
5. Open or update GitHub issues only for concrete, actionable gaps.
6. Add new recurring gap patterns back into this document so later scans get
   sharper.

Use these status values in the ledger:

| Status | Meaning |
| --- | --- |
| `not-scanned` | No current review recorded. |
| `meets-standard` | The standard applies and current code appears aligned. |
| `partial` | The standard exists but is only partly propagated. |
| `not-applicable` | The package/app does not own this concept. |
| `issue-opened` | A GitHub issue tracks the gap. |
| `blocked` | A prerequisite standard or issue must land first. |

## Standards Catalog

### S1. Thin Apps, Typed Package Cores

Apps are runtime shells. Routes are transport adapters. Packages own domain
behavior, typed errors, repositories, services, tests, and reusable contracts.

Look for:

- domain logic in `apps/*`;
- API routes that query databases or providers directly instead of calling a
  package service;
- API adapters that manually compose multi-step lifecycle workflows that sibling
  paths already expose as package-owned service methods;
- package barrels that re-export unrelated owning-package internals;
- app-owned modules that should be package-backed because they coordinate
  durable product behavior.

Primary references:

- `docs/harness/architecture.md`
- `docs/harness/api.md`
- `docs/harness/feature-decision-guide.md`

### S2. Service-Layer Authorization

Sensitive reads, durable mutations, provider calls, storage uploads, workflow
starts, queue publishes, tools, SDK paths, CLI paths, and direct service callers
must reach the same service-layer access decision. API middleware is only a
coarse transport gate.

Look for:

- route middleware permissions with no package/service `@repo/access` check;
- direct service entrypoints that accept an actor but no authorization facts;
- tools, workflows, or queue consumers that invent local permission checks;
- access readers duplicated across packages instead of shared reader factories;
- workspace-scoped actors whose access check validates a workspace but does not
  bind requested resources, mutations, or list results to that workspace;
- cross-package ids accepted as resource links without validating the target row
  belongs to the same organization/workspace through the owning package or a
  shared resource reader;
- denied callers that fail after rows, audit events, provider calls, or storage
  objects have already been created.

Primary references:

- `docs/harness/actions.md`
- `docs/harness/architecture.md`
- `docs/harness/feature-decision-guide.md`
- `docs/harness/resource-links.md`

Current known issues:

- #36, shared DB-backed access readers.
- #37, verified access handoff for tools, workflows, and queue consumers.

### S3. Source-Declared Action Manifests

Product capabilities should be represented in package-local action manifests.
Actions declare stable ids, owner, kind, visibility, surfaces, permissions,
trusted actor metadata, audit expectations, journey requirements, and optional
tool linkage.

Look for:

- public API/CLI/tool behavior with no action id;
- first-party API, CLI, tool, workflow, or journey surfaces that exist in code
  but are absent from the owning action's `surfaces` or `journeyRequirements`;
- action manifests with legacy or incomplete surfaces after the surface is
  stable;
- workflow surfaces whose checker catalog is satisfied by package-local
  constants instead of concrete workflow modules, starters, or runtime
  registrations;
- required permissions that do not match service checks;
- mutations without audit expectations or explicit opt-out reason;
- journey requirements that point to missing or skipped journeys;
- generated domains whose action rails lag behind hand-written package
  standards.

Primary references:

- `docs/harness/actions.md`
- `docs/harness/tool-action-journey-closure.md`
- `docs/harness/product-domain-generator.md`

### S4. Action, Tool, And Journey Closure

The durable product loop is:

```text
Action manifest -> API/service behavior -> optional tool -> agent/tool ledger -> journey proof
```

Tool-linked actions must declare concrete tool metadata, expose a package-owned
descriptor, call the owning package service, record agent/tool behavior where
applicable, and have journey proof for durable state plus audit.

Look for:

- tools that call API routes instead of package services;
- tools that trust descriptor permissions as grants rather than verified caller
  permission facts;
- tool surfaces in action manifests that do not match exported descriptors;
- tool execution without agent ledger proof;
- executable journeys that prove package action behavior but are not linked from
  package action manifests or the action coverage catalog;
- journeys that prove happy-path API behavior but not audit or side effects.

Primary references:

- `docs/harness/actions.md`
- `docs/harness/tool-action-journey-closure.md`
- `docs/ai/agents.md`

### S5. Required Audit For Product Lifecycle

Product-visible lifecycle transitions should emit audit events. Required audit
writes are fail-loud and often transactional with the authoritative product row.
Audit identity is not authorization identity.

Look for:

- durable mutations with no audit event;
- audit calls built inline instead of package-local `src/audit/` helpers;
- audit writes after queue/provider fan-out when the event should precede
  downstream work;
- best-effort audit behavior without a documented exception;
- tests that prove audit success but not audit failure.

Primary references:

- `docs/harness/audit.md`
- `docs/harness/architecture.md`
- `docs/harness/transactional-lifecycle-process.md`

### S6. Transactional Lifecycle Boundaries

Each transaction should model one authoritative product state transition.
Transactions may contain product rows, required audit rows, ledger rows, and
future outbox rows. They must not contain provider calls, storage bytes, parser
execution, AI calls, queues, workflows, email, Stripe, or webhooks.

Look for:

- repositories that open transactions or import transaction runners;
- services that hold transactions across external work;
- package docs missing a transaction matrix for durable lifecycle behavior;
- transitions that are fail-loud/non-atomic but undocumented;
- missing DB-backed rollback tests for transaction-aware transitions.

Primary references:

- `docs/harness/transactional-lifecycle-process.md`
- `docs/harness/architecture.md`

### S7. Durable Async Side-Effect Classification

Post-commit side effects must be classified. If losing the side effect is not
acceptable, write a package-owned outbox row inside the authoritative
transaction and dispatch after commit. If direct publishing or compensation is
acceptable, document why.

Look for:

- direct queue publishes for non-recomputable work;
- declared queue event or topic families without package publishers, package
  handlers, API registration, Vercel trigger wiring, or an explicit
  future-reserved note;
- internal API queue consumers that silently accept unknown valid event names
  when handler drift should be visible;
- retryable outbox state without a runtime/operator drain path;
- provider or storage compensation that is only process-local but treated as
  reliable;
- provider writes followed by metadata or product-row transitions that can fail
  without durable reconciliation, cleanup retry, or an explicit orphan/quarantine
  path;
- provider deletes that happen before metadata lifecycle updates without a repair
  path for rows that still appear available after external bytes are gone;
- queue handlers that mutate protected product state without a verified actor
  or trusted system/workflow action;
- no docs explaining whether a side effect is outbox-backed, recomputable, or
  best-effort.

Primary references:

- `docs/harness/queues.md`
- `docs/harness/agent-automation.md`
- `docs/harness/transactional-lifecycle-process.md`

Current known issues:

- #73, durable outbox guarantees across async side effects.

### S8. API And CLI As First-Party Integration Surfaces

The API is the default integration boundary for local tools, agents, and CLI.
CLI commands should call the running API, preserve JSON output and API error
bodies, and avoid domain repositories. Stable repeated operations should use
explicit `@repo/api-client/client` helpers.

Look for:

- CLI commands importing repositories or package internals;
- repeated manual path/body assembly for stable API operations;
- stable operation helpers that exist but are bypassed by CLI, journeys, or
  agent tooling;
- CLI commands that output prose where agents need JSON;
- action manifests declaring CLI surfaces that do not exist;
- implemented CLI commands missing from the owning package action surfaces or
  package docs still describing that CLI slice as future work;
- API routes missing stable OpenAPI `operationId`s;
- API route error mappers returning stable statuses/codes that are absent from
  the route's OpenAPI response declarations;
- client helper coverage that only exists for one package slice.

Primary references:

- `docs/api/client.md`
- `docs/harness/api.md`
- `docs/harness/cli.md`

Current known issues:

- #74, API operation helpers across CLI command domains.

### S9. Journey Proof And Full E2E Health

Journeys are executable proof across package boundaries and the running API.
They should prove service behavior, durable records, audit events, cleanup, and
relevant side effects. Targeted journey checks should not hide a red full suite
without a linked issue.

Look for:

- action `journeyRequirements` with no matching journey id;
- executable journeys that prove product action behavior but are not referenced
  by the owning action manifest or repository journey catalog;
- journeys that only assert HTTP status and not durable/audit side effects;
- journey fixtures whose default permissions are broad enough to hide missing
  minimum-permission profiles or deny-path coverage;
- e2e flows that depend on unstated provider or local runtime state;
- full journey suite failures recorded only in PR bodies;
- cleanup relying on shared mutable state instead of deterministic worktree
  resources.

Primary references:

- `docs/harness/actions.md`
- `docs/harness/product-journeys.md`
- `docs/harness/testing.md`

Current known issues:

- #75, restore full journey e2e as a clean handoff gate.

### S10. Testing Helper Ladder

Test data should scale deliberately:

```text
builder -> factory -> scenario -> example -> seed/materializer
```

Builders and factories belong in package-local `src/testing/` once a package
owns real behavior. Scenarios create reusable package-local lifecycle graphs.
Examples compose package scenarios into complete app graphs. Seed/materializers
are future operator commands that consume examples.

Look for:

- repeated hand-built fixture graphs in tests;
- examples that write databases, files, or cleanup directly;
- empty testing/scenario/example folders created before behavior exists;
- test helpers deep-importing another package's private files;
- shared database cleanup helpers that omit newer durable tables or only work
  when a parent organization/workspace is also deleted;
- cleanup hints that do not match real database/provider deletion order.

Primary references:

- `docs/harness/testing.md`
- `docs/harness/examples.md`
- `docs/harness/generator-contract.md`

Current known issues:

- #41, examples seed materializer command.
- #42, cleanup/reset support for materialized examples.

### S11. Generator Output Tracks Current Standards

Generators encode current repository standards. If hand-written packages move
ahead, update generator templates before using them as precedent for more
domains.

Look for:

- generated product domains without current access/action/journey rails;
- generator snapshots that omit newer package conventions;
- generated empty capability folders;
- generated docs that do not ask database, access, audit, transaction, journey,
  and tool questions;
- hand-written standard improvements not reflected in generator output.

Primary references:

- `docs/harness/generator-contract.md`
- `docs/harness/product-domain-generator.md`
- `docs/harness/architecture.md`

### S12. Provider Boundary Safety

Provider packages stay plain until they own real operations. Provider-backed
operations need typed failures, safe local/dev behavior, tests, and no default
live third-party side effects.

Look for:

- route handlers calling provider SDKs directly;
- provider credentials required for default unit/integration checks;
- production env or production data required in local worktrees;
- provider failures leaking as generic exceptions;
- provider IDs spreading into product domain models without a documented
  purpose.

Primary references:

- `docs/harness/provider-services.md`
- `docs/harness/environment.md`
- provider-specific docs such as `docs/harness/connectors.md`,
  `docs/harness/storage.md`, `docs/harness/payments.md`, and
  `docs/harness/email.md`.

### S13. Worktree-Local Runtime And Harness Safety

Local resources must be derivable, inspectable, isolated per worktree, and safe
without production credentials. Harness behavior should be idempotent and emit
machine-readable diagnostics.

Look for:

- scripts that bypass `pnpm runtime:setup` or `pnpm db:setup`;
- direct loopback URLs used as the main contract instead of harness-derived
  URLs;
- tests or dev commands mutating shared local state;
- raw production environment variables pulled into local workflows;
- commands that fail silently instead of emitting actionable diagnostics.

Primary references:

- `docs/harness/worktree-runtime.md`
- `docs/harness/harness-quality.md`
- `docs/harness/machine-requirements.md`
- `docs/harness/environment.md`

### S14. Effect, Error, And Failure Model

Effect is the default internal model for non-trivial typed failures, IO,
dependencies, resource ownership, retries, scheduling, and deterministic tests.
Expected failures should be typed and local to the owning package or API module.

Look for:

- expected domain failures thrown as generic exceptions;
- package services returning HTTP-shaped errors;
- API wire errors leaking into owning packages;
- throwing compatibility helpers without an `OrThrow` suffix;
- new Result-style libraries without a documented public plain-value contract.

Primary references:

- `docs/harness/effect.md`
- `docs/harness/architecture.md`
- `docs/harness/api.md`

### S15. Mechanical Checks And Drift Gates

Repository standards should be backed by mechanical checks where practical.
`pnpm signoff:ci` is the current exact-commit handoff gate and runs
`pnpm ci:pr`. Broader persistence, build, and e2e
changes need targeted `test:int`, `test:e2e`, `db:setup`, `verify`, or
package-specific checks.

Look for:

- standards that only exist in prose but could be checked;
- PR handoffs that skip failing checks without a linked issue;
- generated artifacts not covered by drift checks;
- generated contracts whose handwritten helper/adoption surface is not checked
  against documented stable slices;
- package scripts missing expected task names;
- architecture exceptions without allow comments or docs.

Primary references:

- `docs/harness/harness-quality.md`
- `docs/harness/testing.md`
- `docs/harness/architecture.md`
- `docs/harness/actions.md`

## Scan Ledger

Append findings here as package-by-package and app-by-app reviews happen. Keep
entries concise. Detailed evidence belongs in GitHub issues.

| Target | Date | Reviewer | Standards Checked | Status | Issues / Notes |
| --- | --- | --- | --- | --- | --- |
| `packages/actions` | 2026-05-27 | Codex | S3, S4, S8, S11, S15 | `partial` | Package shape, validation, typed errors, tests, and root checker are healthy. Follow-up candidate: action coverage is still asymmetric for non-API surfaces. `actions:check` reports one unchecked SDK surface, CLI command catalog is manual, and CLI reverse coverage is not enforced. |
| `packages/agents` | 2026-05-27 | Codex | S1, S2, S3, S4, S5, S6, S8, S9, S10, S14, S15 | `partial` | Core delegated-work ledger is strong: Effect service/repository seams, org-scoped durable service writes, permission/allowed-tool/approval/budget snapshots, descriptor-driven tool invocation policy, redacted tool IO hashes, required transactional audit, root/SDK import split, AI/chat import-boundary tests, DB repository transaction compatibility, testing scenario, API routes, and CLI commands are in place. Existing issue coverage: #34 closed agent action-permission bypasses, #36/#37 track shared DB-backed access and verified delegated access handoff, #47 closed the CLI command surface itself, and #74 tracks typed API-client helper adoption. Follow-up candidates: `agentActionManifest` omits CLI surfaces for the implemented `agents ...` commands and omits `journeyRequirements` for agents/agent-export/chat-agent journeys; workflow surfaces are declared from package-local ids and passed into the coverage catalog without concrete `packages/workflows` modules/starters; `getNextAgentRunStepSequenceEffect` is exported service behavior but not represented by an action/access contract, so decide whether it should remain internal or gain manifest/access coverage. |
| `packages/tools` | 2026-05-27 | Codex | S3, S4, S10, S14, S15 | `partial` | Core tool primitive is healthy: package-local rules keep it primitive-only, root exports stay free of AI SDK runtime imports, `@repo/tools/ai-sdk` owns the AI SDK adapter, descriptors carry durable id/toolName/permissions/approval/strict metadata, direct execution validates input and output schemas, dynamic registered execution wraps product failures at the tool boundary, registry validation catches duplicate/invalid ids/names/permissions, and testing builders plus the harness echo tool are in place. Existing issue coverage: #37 already tracks the remaining verified access-handoff gap for tools, including the current `exports.create_markdown` path deriving service authorization from descriptor permissions. Follow-up candidates: action/tool closure is still mostly protected by the single exports reference path; product tool registry composition in `apps/api` and the action coverage catalog are hand-maintained lists, so new generated tools require several manual propagation edits before they are runtime-registered, coverage-checked, and journey-proven. Generated tool templates cover descriptor/direct/AI SDK tests, but they do not create an exported descriptor list, registration test, action manifest patch, coverage catalog patch, or journey rail by design; keep scanning future product packages for tools that stop after generation. |
| `packages/workspaces` | 2026-05-27 | Codex | S2, S5, S6, S7, S14, S15 | `partial` | Core service shape is strong: Effect service/repository seams, action manifest, package-local audit/queue folders, transaction-aware create/update/delete, API adapter integration, and outbox-backed `workspace.created` are in place. #73 tracks the remaining outbox drain/concurrency/repo-wide classification work. New follow-up candidate: workspace-scoped actors are validated through `@repo/access`, but service calls do not bind `get`/`update`/`delete` targets or `list` results to the actor workspace; a scoped actor can currently read or mutate another workspace in the same organization if it has workspace permissions. |
| `packages/api-client` | 2026-05-27 | Codex | S8, S15 | `issue-opened` | #74 tracks carrying typed API operation helpers across CLI command domains. Current scan: generated OpenAPI contract, runtime fetch/error normalization, and workspace helper adoption are healthy. Gaps remain: `client.ts` covers only workspaces/documents, omits `parseStorageBackedTextDocumentVersion`, document CLI still bypasses existing document helpers, and `packages/journeys` maintains a second large manual API client. `openapi:check` guards generated drift but not helper coverage/adoption. |
| `packages/api` | 2026-05-27 | Codex | S1, S2, S3, S4, S5, S7, S8, S10, S13, S14, S15 | `partial` | Core API adapter layer is healthy: `createApiApp` composes system, identity, package-backed domain routes, and only explicitly enabled cron routes; Better Auth and API-key auth stay at the boundary; request logging and JSON error handling are installed once; route modules keep schemas, service adapters, route-error mapping, and route tests co-located; OpenAPI operation ids and generated client drift are checked; package behavior mostly remains in owning packages; and app/module tests cover mounted route behavior. Existing issue coverage: closed #13/#18/#19/#20/#33/#34/#67 resolved older action-permission bypasses, #36/#37 track shared access and trusted handoff work, #74 tracks typed API-client helper adoption, and #75 tracks full journey e2e health. Follow-up candidates: route-error mappings and OpenAPI response declarations still drift independently, with concrete misses already found for workspaces 409s, payments 404/409s, connector get-connection 400s, and evidence read-route 400s; `docs/api/endpoints.md` is hand-maintained and currently documents 35 method/path headings while the generated OpenAPI has 68 first-party operations, missing storage-backed document parse plus exports, agents, chats, and payments routes; `docs/api/client.md` still says evidence has no dedicated CLI after evidence CLI commands were added; payments API schemas import billing vocabulary directly from `@repo/db/schema` instead of the owning `@repo/payments` package, so add an API import-boundary check for DB schema/provider leakage outside explicit system readiness. |
| `apps/api` | 2026-05-27 | Codex | S1, S2, S3, S4, S7, S9, S12, S13, S15 | `partial` | Core shell shape is healthy: `server.ts` stays a thin Hono/Nitro entrypoint over `@repo/api`, env validation is centralized in `src/env.ts`, workflow runtime startup requires both an enabled product cron and Vercel or explicit local opt-in, Vercel queue publishing is only wired in deployment runtime, `src/queues/*` delegates to API queue consumers, and `nitro.config.ts` asserts cron JSON drift against `@repo/cron`. Existing issue coverage: #30 now appears to apply to `apps/api` too because direct `pnpm --filter api build` failed on stale workspace `dist` output until `pnpm turbo build --filter=api` restored dependency builds; #37 tracks verified delegated access handoff for tools/workflows/queues; #73 tracks durable async side-effect classification; and #75 tracks full journey e2e health. Follow-up candidates: the app e2e workspace lifecycle is not up to date with service-layer action permissions because `createApiE2eScenario` grants only `organization:read/write`, while `workspaces.create` now requires `workspace:create`, so `pnpm --filter api test:e2e` fails with a 403 on `POST /workspaces`; the API env contract has no app-local unit tests for local-vs-Vercel required variables, related-project URL fallback, workflow runtime opt-in, or `BETTER_AUTH_URL`/`NEXT_PUBLIC_API_URL` equality despite owning auth-origin and worktree-isolation behavior; Vercel Build Output cron and queue trigger emission is still verified manually because normal `api build` skips queue consumer generation unless `VERCEL=1`, package tests only compare source cron definitions, and no test asserts `.vercel/output/config.json` or queue `.vc-config.json`; related-project IDs are tracked and documented but not mechanically checked, so recreated Vercel projects can silently break branch-paired URL resolution; product tool registration still lives as a hand-maintained app-shell list in `src/agent-service.ts`, inheriting the action/tool closure gap noted for `packages/tools`. |
| `apps/cli` | 2026-05-27 | Codex | S1, S3, S8, S9, S13, S14, S15 | `partial` | Core CLI shape is healthy: app-local rules keep it API-first, the Commander entrypoint is thin, T3 env validation resolves `HARNESS_API_URL`/`HARNESS_API_DIRECT_URL`, command output is stable JSON, API keys go through `x-api-key`, API key create/list/revoke uses the documented local `@repo/auth/server` exception, command handlers run Effect programs at the CLI boundary, and unit coverage is broad across handlers, parsing, output, and API error preservation. Existing issue coverage: #43/#44/#45/#46/#47 closed the document/evidence/export/chat/agent CLI command additions, #52 closed the first typed operation-client slice, and #74 tracks broader API operation-helper adoption. Follow-up candidates: most command domains still hand-build paths and request bodies through `runApiCommandEffect`; workspaces is the only migrated `runApiOperationCommandEffect` domain, and documents is now especially stale because `@repo/api-client/client` already exposes document helpers; implemented CLI surfaces are not reverse-checked against action manifests because documents/exports/chats/agents actions omit CLI surfaces, `repositoryCliCommands` omits documents and agents, and `actions:check` still passes; `docs/api/client.md` still says evidence has no dedicated CLI commands; `pnpm --filter cli test:int` has no test files, so the agent-facing smoke surface is verified mostly with fake-fetch unit tests rather than a binary/running-API smoke path. Decision point: payments has API routes/action ids but no CLI command or explicit no-CLI rationale, unlike AI's documented product-specific exception. |
| `packages/journeys` | 2026-05-27 | Codex | S2, S3, S4, S8, S9, S10, S13, S14, S15 | `partial` | Core journey infrastructure is healthy: harness/T3 env loading, managed API runner, API-first step/flow layering, Effect typed errors, idempotent fixture cleanup, direct DB reads limited to setup/cleanup/audit/export mutation verification, and storage-object tracking are in place. #75 tracks restoring the full e2e suite as a green handoff gate. Follow-up candidates: action/journey closure is asymmetric because evidence, agents, and chat journeys prove product/audit behavior but only documents/connectors/exports journey ids are registered in action manifests/catalog; #74 covers replacing the large manual `src/api-client.ts` operation map with stable API-client helpers; most journeys still use broad default fixture permissions, so minimum-permission profiles and deny-path coverage are not persisted beyond connectors and exports; #37 covers the agent export tool's verified access handoff gap. |
| `packages/connectors` | 2026-05-27 | Codex | S1, S2, S3, S4, S5, S6, S7, S8, S10, S12, S14, S15 | `partial` | Core stage-6 connector primitive is broad and mostly coherent: durable connection/sync/cursor/resource/artifact schema and repositories, Effect service/repository/provider seams, package-local action access before API/CLI/provider/storage/document entrypoints, transactional audited lifecycle writes, mock and Google Drive provider contracts with opt-in live tests, metadata secret rejection, provider retry taxonomy, full-sync tombstones, artifact size caps, explicit `create_new_version` materialization, API/CLI surfaces, OpenAPI/action/journey coverage, and import-boundary tests are in place. Existing issue coverage: #72 tracks unhealthy connection sync/fetch gating, #36 tracks shared DB-backed access readers, #73 tracks durable async side-effect cleanup/reconciliation, #74 tracks typed API-client helper adoption, and #75 tracks full journey e2e health. Follow-up candidates: auth-free lifecycle/read helpers (`completeSyncJobEffect`, `failSyncJobEffect`, `getSyncJobEffect`, `getExternalResourceEffect`, `getExternalArtifactEffect`, `listExternalArtifactsEffect`) are still exported on the public `ConnectorsService` without action metadata or access inputs, so decide which are internal workflow ports versus action-gated public reads; connector materialization cleanup after storage upload/document failure is process-local and has no durable connector-side reconciliation/status row, so it inherits #73 until storage/document side effects are resumable; `GET /connectors/connections/{connectionId}` has validated params/query but omits a 400 OpenAPI response. |
| `packages/access` | 2026-05-27 | Codex | S2, S14, S15 | `partial` | Core vocabulary, reader ports, action-registry adapter, trusted actor policy, typed errors, and unit coverage are healthy. Repository-wide adoption remains incomplete: #36 tracks shared DB-backed/default access readers, #37 tracks verified tool/workflow/queue handoff after #36, and a new candidate gap is that `exports.get`/`exports.list` declare action permissions but currently rely on coarse API organization access rather than package service-layer `@repo/access` checks. |
| `packages/api/src/modules/workspaces` | 2026-05-27 | Codex | S1, S2, S8, S14, S15 | `partial` | Thin adapter shape is healthy: schemas, OpenAPI operation ids, API-key middleware, domain actor mapping, service delegation, JSON serialization, local route-error mapping, module tests, app tests, and API e2e lifecycle coverage are in place. Follow-up candidate: `WorkspaceSlugConflictError` maps to stable `409 WORKSPACE_SLUG_CONFLICT`, but create/update route OpenAPI responses omit 409, so generated API clients/docs understate a real conflict path. This module also depends on the package-level workspace-scoped actor fix if API-key actors later gain workspace scope. |
| `packages/audit` | 2026-05-27 | Codex | S5, S6, S10, S14, S15 | `partial` | Core append-only service, DB repository, metadata redaction, typed errors, test helpers, and repository integration coverage are healthy. Follow-up candidate: audit expectations are source-declared in action manifests, but current checks validate declaration shape rather than mechanically proving the owning service/journey emits the declared audit action/outcome. |
| `packages/db` | 2026-05-27 | Codex | S1, S6, S10, S13, S14, S15 | `partial` | Schema, migrations, T3 env, explicit subpath imports, Postgres error classification, updated-at trigger drift tests, and Effect transaction helpers are healthy. Follow-up candidates: `cleanupTestDatabaseResources` does not expose connector or workspace outbox cleanup inputs, so newer durable tables are only cleaned indirectly by parent cascades; the documented root `@repo/db` contract says schema-only, but the root barrel also exports errors and transaction helpers. |
| `packages/examples` | 2026-05-27 | Codex | S3, S4, S8, S10, S13, S15 | `partial` | The root package remains deterministic example composition, while the explicit `@repo/examples/local` adapter owns branded local/development target validation, service-backed artifact-workflow materialization, source-derived receipt projection, receipt decoding, and ordered cleanup. The CLI consumes the adapter without duplicating its resource vocabulary; cleanup validates deterministic run identity and organization ownership, reports deleted/skipped/failed resources, remains idempotent, and has unit plus DB-backed materialize/remove proof. Future work should generalize the adapter only after a second real example repeats the pattern; do not turn it into general database administration or a product action surface. |
| `packages/queues` | 2026-05-27 | Codex | S7, S10, S12, S13, S14, S15 | `partial` | Provider-facing queue shell is healthy: envelope/topic validation, optional T3 env, typed Effect publisher/consumer failures, API queue adapter, thin app consumer entrypoint, and unit coverage are in place. Follow-up candidates: `email.send_requested`/`email-events` are declared but have no package publisher, package handler, API registration, or Vercel trigger; default API consumers inherit unknown-event `accept`, so a valid but unregistered internal event would be acknowledged instead of surfacing drift; queue-event test builder casts ids instead of validating through the package parser. |
| `packages/storage` | 2026-05-27 | Codex | S6, S7, S10, S12, S13, S14, S15 | `partial` | Core primitive shape is healthy: Effect service/repository/provider boundaries, deterministic object keys, T3 Blob env validation, owner-scoped metadata queries, expected-status lifecycle transitions, vocabulary drift tests, testing builders, and direct `@vercel/blob` isolation are in place. #73 broadly tracks side-effect classification and storage-facing flows. Follow-up candidate: successful Blob upload followed by `mark available` repository failure leaves bytes without cleanup/reconciliation, and successful Blob delete followed by `mark deleted` repository failure leaves an available row pointing at missing bytes. Secondary hardening candidate: add a storage import-boundary drift test so app/product imports and raw env access stay mechanically guarded. |
| `packages/documents` | 2026-05-27 | Codex | S1, S2, S3, S4, S5, S6, S8, S9, S10, S12, S14, S15 | `partial` | Core durable artifact shape is healthy: document/version/parse-run/chunk/source-span ownership, storage-backed validation, package-local parsers, fail-closed access, required audit helpers, transaction-aware lifecycle phases, import-boundary tests, unit/integration coverage, and connector/upload journey proof are in place. Follow-up candidate: pasted-text parsing still composes `getDocumentVersion`/checksum/parser/start/fail/complete inside the API adapter while uploaded and storage-backed parsing are package-owned orchestration methods. Surface drift candidate: storage-backed parse reached the package/API/journeys, but #74 still covers missing API-client/CLI helper adoption, and action journey metadata plus the package README lag behind the connector storage-backed path. |
| `packages/evidence` | 2026-05-27 | Codex | S1, S2, S3, S4, S5, S6, S8, S9, S10, S14, S15 | `partial` | Core claim/citation/support-status ledger is healthy: Effect service/repository seams, typed errors, service-layer access, workspace-scoped read/list binding, organization-consistent citation source validation, duplicate/no-op conflict behavior, required transactional audit, thin API adapter, CLI surfaces, import-boundary tests, testing scenarios, and evidence journey proof are in place. Follow-up candidate: `packages/journeys/src/journeys/evidence.e2e.test.ts` proves the evidence lifecycle and audit side effects, but `packages/evidence/src/actions.ts` declares no `journeyRequirements` and `scripts/actions/coverage-catalog.ts` has no evidence journey id, so `actions:check` cannot enforce that proof. #74 covers evidence CLI/api-client helper adoption; secondary API hardening: evidence read routes with validated params/query omit 400 response declarations. |
| `packages/exports` | 2026-05-27 | Codex | S1, S2, S3, S4, S5, S6, S7, S8, S9, S10, S12, S14, S15 | `partial` | Core export primitive shape is strong: pure JSON/Markdown renderers, Effect service/repository seams, transactional create/complete/fail with required audit, storage reserve/upload through `@repo/storage`, thin API adapter, tool descriptor, CLI commands, and API/tool journey proof are in place. Follow-up candidate: `exports.get`/`exports.list` declare `export_artifact:read`, but `GetExportInput`/`ListExportsInput` carry no authorization and the service reads delegate directly after only coarse API organization middleware; #10 closed the older complete/fail write bypass, not this read path. Surface drift candidate: #45 added exports CLI commands, but the exports docs still describe direct CLI/SDK commands as future or non-owned, and `exportActionManifest` omits CLI surfaces while the coverage catalog already lists `exports create/list/get/complete/fail`; #74 covers helper adoption, not this action/doc propagation. `exports.complete` and `exports.fail` expose API/CLI lifecycle rails with audit expectations but no action journey requirement for explicit complete/fail paths. Storage cleanup after finalization failure is process-local and depends on #73 for durable retry/reconciliation. The markdown export tool still inherits #37's verified tool-access handoff gap because actor contexts receive descriptor-required permissions as grants. |
| `packages/chat` | 2026-05-27 | Codex | S1, S2, S3, S4, S5, S6, S8, S9, S10, S14, S15 | `partial` | Core durable transcript primitive is healthy: root/SDK import split, raw AI SDK/agents/tools import-boundary tests, Effect service/repository seams, organization/workspace-scoped reads and writes, private visibility checks, message role/source and AI/agent execution-link validation, required transactional audit for lifecycle rows, direct unaudited attachment exception, thin API adapter, API-backed CLI commands, package testing helpers, and chat plus agent-linked journey proof are in place. Existing issue coverage: #19 closed the action-permission API bypass, #46 closed chat CLI commands, #36/#37 track shared access readers and delegated access handoff, #74 tracks typed API-client helper adoption, and #75 tracks full journey e2e health. Follow-up candidates: `chatActionManifest` declares API surfaces only while implemented `chats ...` CLI commands and chat/agent-chat journeys are absent from action surfaces, `journeyRequirements`, and `repositoryJourneyIds`; `attachChatMessageResourceEffect` and `recordChatMessageCitationEffect` validate parent chat/message/workspace but accept raw document/resource/storage ids without owner-package verification that the linked resource belongs to the same organization/workspace, despite chat docs forbidding cross-organization links; chat's access reader remains a package-local clone pending #36. |
| `packages/ai` | 2026-05-27 | Codex | S1, S2, S3, S4, S5, S6, S8, S9, S10, S12, S14, S15 | `partial` | Core model-execution ledger is strong: Effect service/repository/provider seams, T3 env contract, fake/default and live Gateway providers, raw AI SDK isolation in the live adapter, root import-boundary and SDK-version tests, service-layer action access before provider/repository work, workspace ownership checks, two-phase transactional generation lifecycle with required audit, raw prompt/output redaction tests, DB rollback integration coverage, thin API text-generation adapter, and the documents parser consumer are in place. `ai.generation.object.generate` now declares the concrete exported `AiService.generateObjectEffect` SDK surface, and the source-backed catalog makes `actions:check` verify it. Existing issue coverage: #35 closed the missing AI action/access contract, #36 tracks shared DB-backed access readers, and #75 tracks full journey e2e health. Follow-up candidates: the chat journey proves `generateAiText` and AI audit events, but `aiActionManifest` has no `journeyRequirements` and `repositoryJourneyIds` has no AI/chat journey id, so generation proof is not action-enforced; `docs/harness/actions.md` omits the AI tag from its required API coverage list despite the coverage catalog enforcing it. |
| `packages/workflows` | 2026-05-27 | Codex | S1, S2, S3, S4, S8, S10, S12, S13, S14, S15 | `partial` | Core workflow rails are healthy: package-local rules and docs keep Vercel Workflow as the durable outer runtime, Effect-backed starter and step programs sit behind a `WorkflowRuntime` service seam, input/result/run contracts use Effect Schema, validation/start failures are typed with retry classification, the API cron route helper is thin and `CRON_SECRET`-guarded, generator insertion points/templates exist, and unit coverage exercises schemas, starter behavior, step programs, and direct opt-in cron route integration with fake starters. The starter-only `organization-digest` is now classified as a disabled example, so the root API does not mount it, Vercel does not schedule it, and Nitro does not boot Workflow workers for it. Existing issue coverage: #37 tracks the missing verified access handoff for workflow starts after #36, and #75 tracks full journey e2e health more broadly. Follow-up candidates before promotion: implement real organization selection, digest persistence, durable/audit outcomes, and notification behavior; declare workflow/cron action metadata, trusted actor behavior, permissions, and journey proof; then add deployed-style integration coverage. Secondary cleanup: workflow testing builders carry an `id` field that is not part of the serialized workflow input schema. |
| `packages/cron` | 2026-05-27 | Codex | S3, S4, S8, S10, S12, S13, S15 | `partial` | Core cron registry shape is healthy: job ids, route paths, API paths, schedules, explicit `disabled-example`/`enabled-product` status, and Vercel cron definitions have one typed source; invalid schedules, full API paths, and duplicate ids/paths/schedules are rejected; only enabled product jobs become Vercel definitions; and package tests plus `apps/api/nitro.config.ts` compare `apps/api/vercel.json` against the generated enabled set. The organization digest remains directly testable as an opt-in route helper but is absent from the root API, OpenAPI document, and Vercel schedule while disabled. Existing issue coverage: #37 covers the workflow trusted/access handoff side after #36. Follow-up candidates apply when a job is promoted: represent cron invocation in the action system with source-declared action/trusted actor/journey metadata, keep route errors aligned with OpenAPI responses, and add deployed Build Output API coverage for the enabled schedule. |
| `packages/payments` | 2026-05-27 | Codex | S1, S2, S3, S4, S5, S6, S8, S9, S10, S12, S13, S14, S15 | `partial` | Core durable billing foundation is healthy: T3 Stripe env prefix validation, app-owned env examples, provider/server subpaths, Effect service/repository seams, DB schema constraints for customers/checkout sessions/subscriptions, transaction-aware audit writes, package action access for checkout creation and status reads, tenant-linkage checks, idempotent checkout completion, Stripe idempotency helpers, import-boundary tests keeping direct Stripe imports in the provider client and provider calls out of transaction runners, API routes, and unit/integration coverage are in place. Existing issue coverage: #18 and #23 closed payments action-permission bypasses, and #36 tracks package-local access reader clones. Follow-up candidates: the service imports `createStripeCheckoutSessionIdempotencyKey` from the Stripe provider barrel, whose barrel also re-exports the live Stripe client, so ordinary service/API imports transitively cross the Stripe SDK boundary even though only idempotency is needed; billing lifecycle methods/audit events for customer creation, checkout completion, and subscription snapshots are public service methods but have no action definitions, permissions, trusted/system actor metadata, or journey requirements, so decide whether to make them internal webhook/provider ports or declare full action coverage before exposing flows; `POST /payments/checkout-sessions` maps 404/409 payment errors but its OpenAPI responses omit 404/409; no payment journey proves the API-to-service-to-audit path yet. |

## Scan Queue

Use this queue to plan systematic review. Move a target into the ledger once it
has been reviewed.

### Packages

- `packages/actions`
- `packages/agents`
- `packages/analytics`
- `packages/auth`
- `packages/chat`
- `packages/deployment`
- `packages/email`
- `packages/examples`
- `packages/feature-flags`
- `packages/harness`
- `packages/journeys`
- `packages/logger`
- `packages/next-config`
- `packages/seo`
- `packages/tools`
- `packages/typescript-config`
- `packages/ui`
- `packages/vitest-config`

### Apps

- `apps/app`
- `apps/email`
- `apps/studio`
- `apps/web`

## New Pattern Template

When a scan discovers a recurring standard that is not listed above, append a
new catalog entry using this shape:

```md
### S<N>. <Standard Name>

Short statement of the repository standard.

Look for:

- concrete smell or gap;
- another smell or gap.

Primary references:

- `docs/...`

Current known issues:

- #<issue>, short description.
```

## Issue Creation Template

Use this shape when a scan finds an actionable gap:

```md
## Context

Name the repository concept that exists and explain how this target has not
fully adopted it.

## Current evidence

- File and line evidence.
- Doc or issue evidence.

## Scope

Describe the narrow implementation boundary.

## Acceptance Criteria

- Behavior or docs that must change.
- Tests or checks proving the standard is now persisted.
- Follow-up issues required for larger migrations.

## Suggested verification

- `pnpm --filter <workspace> test:unit`
- `pnpm --filter <workspace> test:int`
- relevant repo checks
```
