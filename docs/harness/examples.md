# Examples And Scenario Architecture

This document captures the current repository shape and the recommended path for
examples and reusable scenario setup.

The goal is not to create another broad primitive immediately. The goal is to
standardize the data-helper ladder that already exists in the repo:

```text
builder -> factory -> scenario -> example -> local adapter -> operator command
```

`docs/harness/generator-contract.md` defines how generators express this ladder.
Examples are a scaling move after package-local scenarios are stable enough to
compose; they are not generated as placeholders by package or product-domain
generators.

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
| `@repo/examples` | open `./resolved` graph kernel, closed artifact-workflow/reference-organization catalog, explicit `./local` adapter, and DB-backed materialize/cleanup proof | `@repo/examples/resolved` is provider-free. The root retains bounded compatibility and the executable catalog; `@repo/examples/local` is the guarded runtime adapter consumed by the separate CLI operator commands. |
| `packages/journeys` | API-first scenario fixture, steps, flows, e2e journeys | Already proves cross-package product flows through the running API. It should stay proof-oriented, not become the example materialization layer. |

The strongest existing precedent is `packages/journeys/src/scenario.ts`, which
creates an organization admin, API key, workspace, cleanup hooks, and storage
tracking. That is very close to the base context examples will need, but
journeys should continue to exercise the public API rather than becoming a
general state materialization system.

## Vocabulary

Use the smallest abstraction that describes the data being created.

The ladder is:

```text
builder -> factory -> scenario -> example -> local adapter -> operator command
```

Each step has one job. Builders and factories make small valid data easy.
Scenarios create package-local lifecycle graphs. Examples compose those package
graphs into complete local/development application state. The local adapter
validates and executes materialization mechanics. The operator command chooses
the environment and owns JSON input/output; it is not part of the example
domain model.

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
- Scenario outputs should include `resources` and `cleanupHints` when they
  create durable records. These are metadata for composition; the package
  scenario does not execute cleanup itself.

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
- Example scenarios return a `ResolvedExample` with a created-resource
  `ExampleGraph` and metadata.
- Cleanup hints belong in `ResolvedExample.metadata.cleanupHints`. They are
  guidance for future seed/materializers, not a durable operation receipt or
  file lifecycle.
- Example scenarios should be deterministic enough for repeatable local examples
  and flexible enough to accept scenario parameters.
- Example scenarios are complete by construction. If an example is selectable,
  it must include every dependency needed for a coherent graph.
- Example scenarios do not write files, expose CLI commands, seed databases
  directly, or execute cleanup.
- Scenario-local `testing/` helpers may materialize an example through real
  package services for integration tests. Keep those implementation details
  behind the explicit `@repo/examples/local` runtime adapter.
- Write-capable scenario-local materializers must require a validated
  local/development target before accepting a DB client. CLI or harness
  commands own environment parsing, then pass the validated target into the
  materializer so direct imports cannot bypass shared-deployment safety policy.

Implemented example scenarios:

- `artifact-workflow`: organization, workspace, documents, evidence claims,
  Markdown/JSON export, audit history, and optional chat/agent trail.
- `reference-organization`: a browser-ready organization and workspace with
  owner, admin, member, and authenticated outsider identities. Its public graph
  contains actor emails plus typed owner/admin/member role assignments, but it
  does not invent Better Auth membership identifiers or expose credential
  material. The local materializer replaces those semantic assignments with
  the real membership records returned by Better Auth.

### Open Resolved Kernel And Closed Catalog

Resolved graph construction and executable example selection are separate
contracts:

- `@repo/examples/resolved` exposes only the generic graph vocabulary,
  deterministic resource-key helper, contract version, and const-generic
  `createResolvedExample` constructor. Its cold-import graph must not include
  scenarios, Effect, provider packages, or local materializer code.
- `@repo/examples` owns the closed implemented catalog: `ExampleName`,
  `exampleNames`, `defaultExampleName`, definition lookup, name narrowing, and
  `createExampleEffect`.
- `ResolvedExample<Name extends string = string>` keeps the default broad
  enough for existing pre-1.0 annotations while preserving exact literals for
  new construction. A custom graph name never becomes selectable merely by
  being constructed.
- Root re-exports of the resolved vocabulary remain temporarily supported for
  compatibility. Extension consumers should prefer the narrow resolved
  subpath, and source/production consumer proof must keep both condition
  branches equivalent.

Candidate future scenarios, not selectable until implemented:

- `ai-assistant-workspace`: chat transcript, agent run, tool invocation, export
  artifact.
- `billing-pilot`: billing customer, checkout session, subscription snapshot.

### Materialization

Materialization turns an example scenario into durable local or development
state. The reusable guarded adapter lives at `@repo/examples/local`; CLI
commands remain the operator boundary.

Rules:

- Do not create a package-local command only to print or persist example data.
- Keep the root `@repo/examples` export importable and deterministic.
- Keep all durable writes and deletes behind `@repo/examples/local` and its
  branded local/development target.
- Keep DB-backed materialization code in scenario-local `testing/` folders when
  it exists only to prove composition through real package services.
- Do not write files from `packages/examples`. If previews or receipts are
  useful later, generate them in the consumer that owns the command or UI.
- Project receipts from the materialized resolved graph instead of duplicating
  resource ids in the CLI.
- Bound receipt arrays, string fields, and serialized size before emitting or
  executing agent-facing JSON.
- Execute cleanup hints in order, reject incomplete or out-of-scope receipts,
  and report deleted, skipped, and failed resources.
- Keep scenario selection honest. `exampleNames` and
  `exampleDefinitions` must include only scenarios that have a real
  implementation and tests.
- Seed/materializer commands should live outside `packages/examples`, be
  explicit about target environment, and fail loudly outside local/development
  contexts.
- Seed/materializers should consume a `ResolvedExample` rather than infer
  created resources. The current root command is
  `pnpm examples:materialize --run-id <id>`, backed by the CLI
  `examples materialize-artifact-workflow` command.
- Cleanup consumes the emitted receipt data through
  `examples cleanup-artifact-workflow --receipt-json <json>`. It does not infer
  resource ids from a run id alone.

The browser-ready reference organization has separate operator commands so the
existing artifact-workflow aliases remain stable:

```bash
HARNESS_REFERENCE_ORGANIZATION_PASSWORD='<local-only-password>' \
  pnpm cli examples materialize-reference-organization \
  --allow-local-password \
  --run-id local-demo

pnpm cli examples cleanup-reference-organization \
  --receipt-json '<materializer-data-json>'
```

The password environment variable and `--allow-local-password` flag are both
required. This deliberate two-part opt-in prevents an inherited password from
silently creating sign-in accounts. The command creates Better Auth credential
accounts through Better Auth's password endpoint, emits only actor emails and a
canonical sign-in URL, and never returns a password, hash, session, or token.
Use `--replace-existing` only to refresh the deterministic resources owned by
the same run id. Replacement first requires the exact prior reference graph and
refuses to delete it when the organization contains additional resources.
Cleanup validates the complete nine-resource receipt graph and
its database ownership before deleting, rejects organization-, user-, or
reference-owned resources outside that receipt while allowing the four
materializer-created credential accounts and non-impersonated browser sessions
for receipt-owned actors, and holds the reference parent and API-key write
scopes through its final preflight and deletion. It then reports repeat cleanup
as skipped.
Artifact-workflow and reference-organization materialization and cleanup also
require the active Postgres host, port, database name, and harness workspace to
match the nearest `.harness/local/resolved.env`; inherited sibling-worktree
overrides fail before the DB client is loaded. Reference materialization also
requires `HARNESS_APP_URL` to match that file's canonical worktree app URL, so
its emitted sign-in link cannot point at a sibling runtime. Reference cleanup additionally
requires the receipt's recorded harness workspace to match that resolved
current-worktree identity; missing or sibling-worktree receipt identity fails
before the DB client is loaded.
Before reference materialization acquires auth or workspace services, both the
caller-supplied DB client and any process-global repositories must prove that
they select the branded target database on the same actual Postgres server
address and port. A mismatched or unverifiable client fails without creating
scenario state.

Every write-capable example command validates all of these facts before loading
write-capable package modules: `DATABASE_URL` is Postgres, its host is local,
its pathname exactly matches `HARNESS_DATABASE_NAME`, and the runtime is local
development or test rather than Preview or Production.

The artifact-workflow projection currently permits at most 128 resources, 128
cleanup hints, 512 characters per string field, and 32 KiB of serialized
projection data. The CLI caps the complete receipt at 40 KiB and rejects it
before JSON parsing when that boundary is exceeded. Cleanup normalizes execution
by `(order, resourceKey)` after validation, so serialized array order cannot
change dependency-safe deletion order.

## Journeys Vs Examples

Journeys and examples are related, but they have different jobs.

| Concern | Journeys | Examples |
| --- | --- | --- |
| Primary goal | Prove product behavior through the running API | Create useful, realistic local/development state |
| Location | `packages/journeys` | Likely `packages/examples` |
| Invocation | Vitest e2e tests | Imported package API |
| Writes | Public API for product actions, direct DB only for setup/cleanup/verification | Prefer services/API for lifecycle writes; controlled direct DB setup where appropriate |
| Output | Test assertions | `ResolvedExample` with `ExampleGraph` metadata |
| Cleanup | Scoped test cleanup | Consumer-defined cleanup from resolved-example hints |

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
    errors.ts
    index.ts
    resolved-examples/
      index.ts
      resolved-example.ts
      types.ts
    local/
      index.ts
      projection.ts
      cleanup.ts
    scenarios/
      artifact-workflow/
        index.ts
        definition.ts
        example.ts
        graph.ts
        testing/
          assertions.ts
          db-composition.int.test.ts
          materialize.ts
          readback.ts
      index.ts
  vitest.config.ts
  vitest.unit.config.ts
```

The root `@repo/examples` export owns the closed scenario catalog and retains
pre-1.0 resolved-kernel re-exports. `@repo/examples/resolved` is the narrow
provider-free extension surface. `@repo/examples/local` owns the guarded
materializer, receipt projector, and cleanup executor. There is no
package-local command or file writer.

Each selectable example should have a scenario directory once it coordinates
multiple packages. Keep `definition.ts` for catalog metadata, `example.ts` for
the public `create...ExampleEffect`, `graph.ts` for deterministic resolved
graph construction, and `testing/` for DB-backed composition proof helpers.

`pnpm gen example` is reserved as a future docs-only generator placeholder for
this scenario directory shape. It should create complete example graph rails
inside `packages/examples`, not seed data, write files, expose a command, or
execute cleanup. `pnpm gen scenario` is the package-local precursor: it would
create lifecycle graph rails under `packages/<owner>/src/testing/scenarios/`
once a package has a real reusable scenario. Materializer behavior remains an
explicit adapter that consumes a resolved example.

```text
@repo/<owner>/testing   -> builders, factories, package scenarios
@repo/examples          -> complete example graphs
@repo/examples/local    -> guarded materialize/project/cleanup adapter
packages/journeys       -> API-first proof paths that may reuse scenario ideas
apps/cli                -> operator commands and JSON receipts
```

`@repo/examples` exposes a small implemented catalog:

```ts
exampleNames
exampleDefinitions
defaultExampleName
getExampleDefinition(name)
createExampleEffect({ name })
```

That catalog is executable, not aspirational. Future examples should stay in
docs as candidates until they have a scenario implementation and tests.

## Composition Model

```mermaid
flowchart TD
  builders["Package builders"]
  factories["Package factories"]
  packageScenarios["Package testing scenarios"]
  exampleScenarios["packages/examples scenarios"]
  localAdapter["@repo/examples/local adapter"]
  consumer["Test, journey, or CLI operator"]
  liveState["Optional local/development app state"]
  journeys["packages/journeys e2e proof"]

  factories --> builders
  builders --> packageScenarios
  factories --> packageScenarios
  packageScenarios --> exampleScenarios
  exampleScenarios --> consumer
  consumer --> localAdapter
  localAdapter --> liveState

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

The example should return a resolved example. The output is not a durable
operation receipt; it is an in-memory description of the created graph.

```ts
type ExampleResourceReference = {
  readonly label: string | null
  readonly lifecycle: "created" | "referenced"
  readonly ownerPackage: string | null
  readonly resourceId: string
  readonly resourceKey: string
  readonly resourceType: string
}

type ExampleCleanupHint = {
  readonly operation: "archive" | "delete" | "manual" | "reset"
  readonly order: number
  readonly reason: string | null
  readonly resourceId: string
  readonly resourceKey: string
  readonly resourceType: string
}

type ExampleGraph = {
  readonly agentRunIds: readonly string[]
  readonly chatIds: readonly string[]
  readonly documentIds: readonly string[]
  readonly evidenceClaimIds: readonly string[]
  readonly exportArtifactIds: readonly string[]
  readonly organizationId: string
  readonly primaryResourceKey: string | null
  readonly resourceKeys: readonly string[]
  readonly resources: readonly ExampleResourceReference[]
  readonly storageObjectIds: readonly string[]
  readonly userIds: readonly string[]
  readonly workspaceId: string
}

type ResolvedExample = {
  readonly contractVersion: 1
  readonly createdAt: Date
  readonly graph: ExampleGraph
  readonly id: string
  readonly kind: "resolved_example"
  readonly metadata: {
    readonly cleanupHints: readonly ExampleCleanupHint[]
    readonly values: Readonly<Record<string, unknown>>
  }
  readonly name: "artifact-workflow"
}
```

`resourceKey` is always `${resourceType}:${resourceId}`. `createResolvedExample`
normalizes resources and cleanup hints by this key, dedupes duplicate resource
references, sorts ID arrays, and falls back to the first resource key when a
provided primary key is not present. This keeps the graph deterministic for
previews, journeys, and local materializer consumers while preserving the root
package as plain composition code.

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
   - `packages/examples` now exists in the README shape map with
     resolved-example contracts and implemented artifact-workflow and
     reference-organization examples.
   - Document that examples are local/development-only and must not silently
     target production resources.

5. Keep command and adapter ownership distinct.
   - Import `@repo/examples` for deterministic example graphs.
   - Import `@repo/examples/local` only for guarded local materialization,
     projection, or cleanup.
   - Keep command parsing, environment loading, JSON output, and exit status in
     `apps/cli`.

## Recommended Implementation Order

1. Harden the testing helper standard in docs and generators.
2. Keep package-local scenarios focused on stable, reusable lifecycle graphs.
3. Keep the first `packages/examples` scenario small and deterministic:
   `artifact-workflow`.
4. Add DB-backed composition tests when they prove an example can be coherently
   materialized through package services.
5. Project machine-readable receipts directly from resolved graphs.
6. Add idempotent, receipt-driven cleanup before relying on materialized demo
   state in repeated agent workflows.

## Strong Opinion

Materialization remains operator behavior, not the domain model. The reusable
model is example scenario composition plus a narrowly named local adapter. The
CLI owns command/environment/output behavior; the adapter owns validated
materialization projection and cleanup mechanics. Neither surface writes
receipt files implicitly.

Also do not make examples a replacement for journeys. Journeys prove product
behavior. Examples create useful state. They should share vocabulary and some
helper concepts, but they should remain separate tools.
