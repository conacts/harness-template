# Examples And Scenario Architecture

This document captures the current repository shape and the recommended path for
examples, seed data, and reusable scenario setup.

The goal is not to create another broad primitive immediately. The goal is to
standardize the data-helper ladder that already exists in the repo:

```text
builders -> factories -> package scenarios -> example scenarios -> seed commands
```

## Current Read

The repository already has the start of this model, but it is uneven.

| Package | Current helper shape | Notes |
| --- | --- | --- |
| `@repo/db` | `./testing` with builders, factories, cleanup | Strong DB-level foundation for users, organizations, members, workspaces, storage objects, chats, and AI generations. |
| `@repo/documents` | `./testing` with builders, factories, parsers, memory repository, and parsed-document scenario | Good package-local model for document lifecycle setup. |
| `@repo/evidence` | `./testing` with builders, factories, memory repository, and supported-claim scenario | Good package-local model for claim/citation setup. |
| `@repo/exports` | `./testing` with builders, factories, fake storage, and completed-export scenario | Good artifact helper surface with storage and audit composition. |
| `@repo/chat` | `./testing` with Chat SDK config helpers, durable chat ledger builders/factories, memory repository, and private-transcript scenario | Chat can now compose transcripts without reaching into DB testing helpers for every durable record shape. |
| `@repo/agents` | `./testing` with builders, factories, memory repository, and completed-run scenario | Agent profiles, runs, permission snapshots, steps, tool invocations, approvals, artifacts, and chat link records now have package-local helpers. |
| `@repo/workspaces` | `./testing` with builders, factories, actor helpers, and memory repository | Workspace setup now follows the builder/factory convention while keeping actor-context helpers available through factories. |
| `@repo/storage` | `./testing` with builders/factories | Storage now exposes deterministic object metadata helpers; provider byte fakes can be added when a package scenario needs them. |
| `@repo/payments` | `./testing` with builders/factories | Billing customer, checkout-session, and subscription snapshot helpers are available for future billing example scenarios. |
| `@repo/examples` | package shell with manifest types, typed errors, and artifact-workflow scenario | The first scenario composes public package testing surfaces and returns a manifest; harness can persist and clean up local run manifests by run key. |
| `packages/journeys` | API-first scenario fixture, steps, flows, e2e journeys | Already proves cross-package product flows through the running API. It should stay proof-oriented, not become the demo seed engine. |

The strongest existing precedent is `packages/journeys/src/scenario.ts`, which
creates an organization admin, API key, workspace, cleanup hooks, and storage
tracking. That is very close to the base context examples will need, but
journeys should continue to exercise the public API rather than becoming a
general seed system.

## Vocabulary

Use the smallest abstraction that describes the data being created.

### Builders

Builders are pure fluent helpers for readable setup.

Rules:

- Builders live in `packages/<owner>/src/testing/builders/`.
- `.build()` returns data only.
- A builder may expose an explicitly named side-effect method only when that is
  already the package convention, such as `@repo/db/testing` builders with
  `.insert(db)`.
- Builders should model the package's own records and inputs, not another
  package's lifecycle.

Example:

```ts
documentBuilder()
  .forOrganization(organizationId)
  .title("Security policy")
  .build()
```

### Factories

Factories create valid data in one call with optional overrides.

Rules:

- Factories live in `packages/<owner>/src/testing/factories/`.
- Factories should be pure by default.
- Factories should provide the canonical valid minimum for the owning package's
  records, inputs, or service calls.
- Builders should usually delegate to factories for their defaults.

Example:

```ts
buildDocumentRecordInput({ organizationId, title: "Security policy" })
```

### Package Scenarios

Package scenarios create a reusable relationship graph or lifecycle inside one
package boundary.

Rules:

- Scenarios live in `packages/<owner>/src/testing/scenarios/` once the package
  has repeated multi-record setup.
- A package scenario may depend on public testing exports from lower foundation
  packages, such as `@repo/db/testing` or `@repo/audit/testing`.
- A package scenario should not deep import another package's private `src/*`
  implementation files.
- A package scenario should not own cross-product orchestration. It should
  produce the smallest useful domain graph for its owner.

Examples:

- `documents`: create a document, available version, parse run, chunks, and
  source spans.
- `evidence`: create a claim with citations and a support status, given source
  document references.
- `exports`: create a completed Markdown export using fake storage.
- `agents`: create a profile, run, step, tool invocation, approval, and artifact.
- `chat`: create a transcript with user and assistant messages.

### Example Scenarios

Example scenarios compose package scenarios into a realistic application state.

Rules:

- Example scenarios should live in a dedicated package only after package-local
  scenarios are consistent enough to compose.
- The likely home is `packages/examples`.
- Example scenarios import public `@repo/<package>/testing` surfaces, public
  package services, or API clients. They should not deep import private package
  implementation files.
- Example scenarios return a manifest of created IDs, labels, and cleanup hints.
- Example scenarios should be deterministic enough for repeatable local demos and
  flexible enough to accept scenario parameters.

Example scenarios:

- `artifact-workflow`: organization, workspace, documents, evidence claims,
  Markdown/JSON export, audit history, and optional chat/agent trail.
- `ai-assistant-workspace`: chat transcript, agent run, tool invocation, export
  artifact.
- `billing-pilot`: billing customer, checkout session, subscription snapshot.

### Seed Commands

Seed commands execute example scenarios against a local or development database.

Rules:

- Do not create a `packages/seed` package first unless seed behavior becomes a
  reusable primitive with meaningful logic.
- Prefer `packages/examples` for the scenario implementation and a harness or
  CLI command for operator access.
- Seed commands must be explicit about target environment. They should fail
  loudly outside local/development contexts.
- Seed commands should be idempotent by run key or create a manifest that allows
  cleanup and re-run.

## Journeys Vs Examples

Journeys and examples are related, but they have different jobs.

| Concern | Journeys | Examples |
| --- | --- | --- |
| Primary goal | Prove product behavior through the running API | Create useful, realistic local/development state |
| Location | `packages/journeys` | Likely `packages/examples` |
| Invocation | Vitest e2e tests | Harness/CLI/operator command |
| Writes | Public API for product actions, direct DB only for setup/cleanup/verification | Prefer services/API for lifecycle writes; controlled direct DB setup where appropriate |
| Output | Test assertions | Scenario manifest and seeded records |
| Cleanup | Scoped test cleanup | Explicit cleanup/reset by manifest or run key |

Journeys can reuse scenario ideas, but they should not import package services to
perform product actions. Examples can be more pragmatic because their job is to
materialize state, but they should still avoid bypassing important audited
lifecycle services.

## Target Structure

The target shape should look like this:

```text
packages/<owner>/src/testing/
  builders/
    index.ts
    <entity>.ts
  factories/
    index.ts
    <entity>.ts
  scenarios/
    index.ts
    <lifecycle>.ts
  index.ts
  repository.ts
  types.ts

packages/examples/
  AGENTS.md
  README.md
  package.json
  src/
    examples.ts
    env.ts
    errors.ts
    index.ts
    manifests/
      index.ts
      manifest.ts
      types.ts
    scenarios/
      artifact-workflow.ts
      index.ts
    seed.ts
    seed-cli.ts
  vitest.config.ts
  vitest.unit.config.ts
```

The root `@repo/examples` export stays focused on scenario contracts. The
local seed runner is available through `@repo/examples/seed`; `seed-cli.ts` is
only a package-owned adapter used by the harness delegate.

```text
@repo/examples        -> scenario contracts
@repo/examples/seed   -> local/development seed manifest runner
packages/harness       -> user-facing operator command
```

The first command is harness-local:

```sh
pnpm harness demo-data run artifact-workflow local-demo
pnpm harness demo-data cleanup <manifest-id>
```

`demo-data` also has the `seed` alias for operator readability:

```sh
pnpm harness seed run artifact-workflow local-demo
```

The current command persists an ignored run manifest under the worktree harness
state directory. It is intentionally local/development-only and refuses
production or Vercel deployment environments. It does not yet materialize
durable database rows.

## Composition Model

```mermaid
flowchart TD
  builders["Package builders"]
  factories["Package factories"]
  packageScenarios["Package testing scenarios"]
  exampleScenarios["packages/examples scenarios"]
  seedCommand["Harness or CLI seed command"]
  liveState["Local/development app state"]
  journeys["packages/journeys e2e proof"]

  factories --> builders
  builders --> packageScenarios
  factories --> packageScenarios
  packageScenarios --> exampleScenarios
  exampleScenarios --> seedCommand
  seedCommand --> liveState

  packageScenarios -. reusable ideas .-> journeys
  journeys -. validates public flow .-> liveState
```

## First Useful Example Scenario

The first scenario should mirror the artifact workflow kernel:

```text
organization admin
-> workspace
-> uploaded document
-> parsed chunks/source spans
-> evidence claim + citation + support status
-> Markdown export stored in storage
-> optional chat transcript
-> optional agent run/tool invocation
-> audit history
```

The scenario should return a manifest:

```ts
type ExampleScenarioManifest = {
  readonly id: string
  readonly name: "artifact-workflow"
  readonly createdAt: Date
  readonly organizationId: string
  readonly workspaceId: string
  readonly userIds: readonly string[]
  readonly documentIds: readonly string[]
  readonly evidenceClaimIds: readonly string[]
  readonly exportArtifactIds: readonly string[]
  readonly storageObjectIds: readonly string[]
  readonly chatIds: readonly string[]
  readonly agentRunIds: readonly string[]
}
```

Keep the first scenario small. The value is deterministic composition, not a
massive fake customer universe.

## Current Status

The package-local helper rails and first examples package are now in place.

1. Keep package-local testing surfaces standardized.
   - `@repo/storage` and `@repo/payments` now expose `./testing`.
   - `@repo/agents` now has builders/factories for durable agent ledger
     records.
   - `@repo/workspaces/testing` now follows the builder/factory convention while
     keeping actor-context helpers available.
   - Durable chat record helpers now live in `@repo/chat/testing`; DB insert
     helpers remain in `@repo/db/testing` for DB-specific setup.

2. Package-local scenarios now exist where the lifecycle is already stable.
   - `documents`: parsed uploaded text document.
   - `evidence`: supported claim from provided source references.
   - `exports`: completed Markdown export with fake storage.
   - `agents`: completed run with tool invocation, approval, step, and artifact.
   - `chat`: simple private transcript with user and assistant messages.

3. Generator rails now document the testing ladder.
   - Product-domain generator docs describe the builder/factory/scenario ladder.
   - Durable package templates include scenario guidance.
   - Templates warn against empty `scenarios/` folders unless a real starter
     scenario exists.

4. Keep the docs current as the model expands.
   - `docs/harness/testing.md` now documents the examples distinction.
   - `packages/examples` now exists in the README shape map with manifest
     contracts, an artifact-workflow scenario, and local seed manifest runner.
   - Document that examples are local/development-only and must not silently
     target production resources.

5. Keep the operator path harness-first.
   - Use `pnpm harness demo-data ...` for local/development state.
   - Use CLI only when product-facing seed or demo operations need to be part of
     the app contract.

## Recommended Implementation Order

1. Harden the testing helper standard in docs and generators.
2. Keep package-local scenarios focused on stable, reusable lifecycle graphs.
3. Keep the first `packages/examples` scenario small and deterministic:
   `artifact-workflow`.
4. Add DB-backed scenario materialization behind the harness-local seed command.
5. Add a journey that verifies the seeded scenario is coherent through public
   API reads where practical.

## Strong Opinion

Do not start by creating `packages/seed`. Seed is an operator behavior, not the
domain model. The reusable model is example scenario composition. Once
`packages/examples` can create and describe realistic state, a harness command,
CLI command, or test fixture can decide how to run it.

Also do not make examples a replacement for journeys. Journeys prove product
behavior. Examples create useful state. They should share vocabulary and some
helper concepts, but they should remain separate tools.
