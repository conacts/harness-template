# Testing Standard

Vitest is the standard test runner for TypeScript and React code in this
repository.

## Commands

```bash
pnpm test
pnpm ci:pr
pnpm signoff:ci
pnpm test:unit
pnpm test:int
pnpm test:e2e
pnpm --filter <workspace> test
pnpm --filter <workspace> test:unit
pnpm --filter <workspace> test:int
pnpm --filter <workspace> test:e2e
```

Before choosing test scope, run the affected-change workflow in
[`development-velocity.md`](./development-velocity.md). Use
`pnpm --silent change:plan --base <parent>` to inspect the changed workspaces
and risk surfaces, then `pnpm change:check --base <parent>` for the fast affected
typecheck and unit-test loop. These commands guide local iteration; the owning
issue's risk-specific layers and exact-head signoff remain authoritative.

Use `pnpm ci:pr` while iterating as the practical fast confidence path. It
includes lint and workspace typechecking, so the exact-SHA `signoff/ci` handoff
cannot succeed with a lint violation or TypeScript diagnostic. Workspace
typechecking includes test sources and therefore owns compile-time contracts
such as intentional `@ts-expect-error` assertions; Vitest's runtime
transformation does not replace that proof. The root script in `package.json`
is the executable source of truth for its remaining checks; do not duplicate
that list in workflows or prose.

After the pull-request branch is committed and pushed, use `pnpm signoff:ci` as
the handoff gate. It runs `pnpm ci:pr`, verifies the repository did not change,
and publishes `signoff/ci` for the exact pushed SHA. See
[`signoff.md`](./signoff.md).

Pair the signoff handoff with targeted DB or e2e checks when the change touches
persistence, migrations, API runtime behavior, or cross-package journeys. Prefer
package-scoped commands such as `pnpm --filter @repo/documents test:int` or
`pnpm --filter @repo/journeys test:e2e` over running the whole repo by habit.
Harness resource-ownership tests use an injected temporary machine registry;
they must cover canonical same-named checkout identity, concurrent allocation,
repeat-setup idempotence, stale checkout reclamation, explicit override
collision, interruption recovery around registry/local pointer writes, occupied
candidate ports, listening-port migration refusal, retained orphan listeners,
and malformed or foreign private leases without touching the developer's real
`~/.harness` registry.
Suites that use direct database builders, queries, or cleanup first call
`assertCurrentWorktreeTestDatabaseTarget` from `@repo/harness/testing/env` in
`beforeAll`, after loading resolved harness env and before any write. That
test-only guard compares the active database URL with the nearest checkout's
resolved harness target, so an inherited sibling-worktree `DATABASE_URL` fails
instead of receiving test mutations. Worktree target selection stays in the
harness testing boundary rather than being coupled to a particular fixture or
generic database writer. The guard mirrors node-postgres target parsing: it
rejects decoded exact lowercase `host` and `port` URL query keys in both the
active and resolved connection strings, including percent-encoded and repeated
forms, and preserves reserved database-path encoding when comparing database
names. Case-distinct and unrelated query parameters remain allowed because
node-postgres does not use them to override the host, port, or pathname-selected
database in this connection path. The suite then calls `assertTestDatabaseReady`
from `@repo/db/testing`; this separate schema preflight reports missing
current-schema tables and points agents to `pnpm db:setup`. Neither guard
provisions databases or suppresses cleanup failures.

When cleanup must outlive one test hook, retain it with
`createRetryableCleanupSlot` from `@repo/harness/testing/cleanup`. Registering a
replacement while cleanup remains pending fails loudly. Pair the ordinary
`afterEach` attempt with a `beforeEach` retry that must finish before another
test body can acquire resources, plus one bounded final `afterAll` retry. A
suite that owns both a scenario callback and directly inserted builder records
should use separate retained slots and attempt both from every hook. Register
the direct-resource slot before the first write and add each stable identifier
immediately after its write succeeds; do not leave those identifiers only in a
test-local `finally` that disappears when cleanup rejects.

The app-owned e2e runner builds and starts the app and web workspaces with
`next start` when their worktree targets are not already running. This keeps
browser-security assertions on the production rendering path, including
per-request nonce injection and cache behavior. The API remains a managed local
service for full-stack scenarios. The product app enables Next's test proxy for
local worktree builds, including this production-mode runner, while deployed
production builds leave it disabled.

## Feature Verification Contract

The owning Linear issue must name the smallest sufficient verification layers
before implementation begins:

- unit tests for deterministic logic, policies, schemas, formatting, and
  component states;
- integration tests for database, transaction, auth, provider, email, storage,
  payment, or package-adapter behavior;
- API or journey e2e tests for public transport, cross-package behavior,
  durable side effects, audit, and allow/deny paths;
- computer/browser exploration for real UX, accessibility, cookies, console,
  network, and visual failure states; and
- automated browser e2e for load-bearing browser flows.

Public-entrypoint boundary changes need process-isolated import tests, not only
in-process module assertions. `pnpm architecture:check` runs each declared
runtime-free export in a fresh supported-Node process across source and built
production conditions, including a distinct CommonJS `require` target when the
export map declares one, once with provider variables absent and once with
unrelated env keys malformed. Add a focused valid core/adapter fixture and an
invalid eager-import fixture when changing the checker. A package test that has
already populated the module cache does not prove cold-import safety.

Computer or browser control is an implementation and diagnosis tool. It gives
agents direct evidence from the running worktree, but it is not a durable test
artifact. When a browser flow is required for feature completion, encode the
successful path and important denied or failed path in a repeatable suite.
Record useful screenshot and log references in Linear or the PR without
recording cookies, keys, tokens, or secrets.

## Disposable Experiments

Use `.experiments/` for PR-specific scripts, free-form package API trials,
temporary diagnostics, and lightweight applications that help answer a
development question. Keep these experiments outside `pnpm-workspace.yaml` and
assume they can be deleted at any time.

An ignored experiment is exploratory evidence, not a required verification
layer. If a behavior matters to the product or harness contract, promote it
into the smallest appropriate tracked unit, integration, journey, browser test,
example, or operator command. Use `.repos/` only for external repository
checkouts used as source references.

Desktop-level computer-use control and browser automation are separate
capabilities. Linux agents commonly lack desktop computer-use while still
supporting headless Chromium through `agent-browser`, Playwright, or the
repository-selected browser runner. Prefer that browser runner for DOM,
cookie, console, network, and interaction checks. If neither desktop control
nor browser automation is available, do not replace a required functional flow
with shallow component tests: keep the work blocked or add committed browser
e2e coverage that another supported environment can execute.

UI tests should be functionality-first. Unit-test deterministic state
selection, authorization gating, data transformation, and interaction logic
when those tests provide a fast failure signal. Avoid tests whose primary value
is freezing incidental copy, class names, DOM nesting, or visual layout. Use
browser e2e for load-bearing navigation, session persistence, organization
switching, forms, and other behavior that can fail despite plausible markup.

Move a feature to `In Review` only after its targeted layers pass and
`pnpm signoff:ci` publishes evidence for the exact pushed SHA. Follow
[`linear.md`](./linear.md) for readiness, status, and completion semantics.

Use `pnpm verify` as the heavier local handoff gate, not the default PR check.
It checks the workspace script contract and source registry, provisions the
current worktree database through `pnpm db:setup`, checks OpenAPI drift, then
runs format, lint, typecheck, build, and standard tests. Keep format and build
here: unlike lint and typecheck, they are not required for every fast exact-SHA
signoff and may need broader generated/runtime coverage.

Distribution and project-identity changes have explicit disposable checks:

```bash
pnpm registry:check
pnpm rename:check
```

`registry:check` installs the composed pilot into a clean consumer without
overwrite, then checks workspace shape, architecture, typecheck, build, and
focused tests. `rename:check` copies the full reference into an isolated
checkout, verifies check-mode JSON and exit behavior, renames through the root
alias, runs runtime setup, workspace checks, full typecheck and build, accepts a
zero-result identity scan, and keeps Turbo cache state inside the fixture.

The root standard test command runs at most four workspace test tasks at once,
and the shared Vitest base profile gives each workspace at most two workers.
Keep both limits centralized. They prevent nested Turborepo and Vitest
parallelism from exhausting worker processes during a full-repository handoff
while preserving package-level parallel test execution.

Use watch mode during local development:

```bash
pnpm test:watch
pnpm --filter <workspace> test:watch
```

## Conventions

- Name fast isolated tests `*.unit.test.ts` or `*.unit.test.tsx`.
- Name tests that require real harness resources `*.int.test.ts` or
  `*.int.test.tsx`.
- Name full-stack flows that cross the running app boundary `*.e2e.test.ts` or
  `*.e2e.test.tsx`.
- Keep package-local `vitest.config.ts`, `vitest.unit.config.ts`, and
  `vitest.int.config.ts` files as thin re-exports from `@repo/vitest-config`.
  Add `vitest.e2e.config.ts` only when a workspace owns explicit e2e flows. Do
  not encode filename logic in package scripts.
- `pnpm test` intentionally runs only unit and integration tests. Run
  `pnpm test:e2e` explicitly for tests that need live services, credentials, or
  browser state.
- The CLI standard profile excludes `apps/cli/src/cli.int.test.ts`. That smoke
  suite intentionally targets an already-running API and remains available
  through `pnpm --filter cli test:int`; excluding it keeps `pnpm test` and
  `pnpm verify` self-contained after database setup.
- Keep fast unit tests close to the code they cover.
- Test files are excluded from the default 800-line file-size advisory because
  long lifecycle and integration tests can be clearer as a single scenario file.
  This is a pass, not a preference: run `pnpm file-lines:check:tests` when a
  test file becomes hard to scan and consider splitting by lifecycle, scenario,
  or fixture category.
- Before hand-assembling test records, check for a package-local factory,
  builder, or scenario helper.
- Put reusable test factories, builders, and scenario helpers in explicit
  `testing` or `test-support` modules.
- Keep scalable helper categories in directories. Prefer
  `testing/factories/<entity>.ts` and `testing/builders/<entity>.ts` over
  growing a single catch-all helpers file.
- Prefer real parsing and typed fixtures over ad hoc object probing.
- Do not use shared mutable external resources in tests unless they are
  selected and validated through the harness for the current worktree.
- Browser and auth tests must use a worktree-specific browser profile or cookie
  store once that harness layer exists.
- For audited lifecycle transitions, test both the successful audit event and
  the failure path. Audit failure should stop downstream fan-out such as queue
  publishing unless the owning package has documented a stronger transaction
  boundary.
- For transaction-aware lifecycle transitions, add DB-backed integration tests
  that prove success commits all rows and required audit together, and that
  required audit failure rolls back the matching product rows. Keep provider,
  parser, AI, queue, workflow, email, Stripe, and webhook work outside the
  transaction and protect that rule with a focused boundary test when the risk
  is non-obvious.

## Shared Vitest Config

Shared Vitest profiles live in `packages/vitest-config`. Each app or package
keeps package-local `vitest.config.ts`, `vitest.unit.config.ts`, and
`vitest.int.config.ts` files as thin re-export entrypoints so Turborepo can keep
orchestrating tests by workspace.

The shared config package is organized by responsibility:

- `base.ts` owns common Vitest defaults and the `createVitestConfig(...)`
  helper.
- `patterns.ts` owns filename globs for unit, integration, e2e, standard, and
  all test groups.
- `unit.ts`, `integration.ts`, `standard.ts`, `e2e.ts`, and `all.ts` own the
  named profile configs and default exports.
- `index.ts` is only a barrel export. Do not move profile definitions back into
  the root entrypoint.

Prefer adding a new profile to `packages/vitest-config` before copying config
logic into a workspace. Keep workspace configs as declarative re-exports unless
that workspace needs a real local override.

Shared profiles set `allowOnly: false` unconditionally. This makes `it.only`,
`test.only`, and `describe.only` fail in local runs as well as CI, without
depending on an ambient `CI` variable. The Oxlint `vitest/no-focused-tests`
rule provides the matching fast source check. Workspace overrides must not
weaken either guard.

## Test Data Helpers

Use the smallest helper that makes the test clearer:

- **Builders** create readable scenario setup through a fluent API. Use them
  when the values communicate test intent, such as
  `userBuilder().email("owner@example.test").emailVerified().build()`.
- **Factories** create a valid record in one call with optional overrides. Use
  them for compact setup where the object shape is not the point of the test.
- **Scenario helpers** create relationship graphs. Add them only after the same
  multi-record setup appears in multiple tests or expresses a durable domain
  concept.
- **Examples** compose package-local scenarios into complete local/development
  application graphs through `@repo/examples`.
- **Future seed/materializers** may consume examples and decide how to persist,
  idempotently refresh, or clean up local state. They are not part of
  `@repo/examples`.

The full ladder is:

```text
builder -> factory -> scenario -> example -> future seed/materializer
```

The auth-owned reference organization is the canonical persisted scenario for
tests that compare owner, admin, member, and authenticated non-member behavior.
Use its public `@repo/auth/testing` boundary instead of hand-inserting a shared
identity graph, and follow its scope, lazy-session, and cleanup contract in
[`reference-organization.md`](./reference-organization.md). It remains an
ephemeral scenario at the `scenario` rung of this ladder; do not treat it as a
persistent seed or example materializer.

`docs/harness/generator-contract.md` defines how generators express this ladder.
Generated packages should create only the helper levels that are valid for the
package status. Do not add empty scenario, example, or seed/materializer rails
just because a future product might need them.

Two future generator placeholders are reserved for the next scaling moves:

- `pnpm gen scenario` would create package-local lifecycle graph rails under
  `packages/<owner>/src/testing/scenarios/` after builders, factories, and a
  reusable lifecycle already exist.
- `pnpm gen example` would create complete example graph rails under
  `packages/examples/src/scenarios/<example>/` after the involved packages have
  public testing scenarios or stable public services to compose.

Neither future generator should seed databases, write files, execute cleanup, or
create CLI/harness commands. Seed/materializer behavior remains future adapter
work that consumes a resolved example.

Builders must keep side effects explicit. `.build()` should return data only.
Use `.insert(db)` or another clearly named method when a helper writes to an
external resource.

Keep builders aligned with the package domain. For example, DB user builders
should model database user columns; Better Auth credential setup should live in
an auth testing helper instead of adding password behavior to a DB user builder.

### Durable Package Testing Rails

Durable packages should expose a public `./testing` entrypoint once they own
real service or repository behavior. Keep the ladder explicit:

```text
src/testing/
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
```

Do not create every folder by default. Create only the folders that contain real
helpers:

- Add `factories/` when tests need terse valid records or service inputs.
- Add `builders/` when fluent setup makes test intent clearer than overrides.
- Add `scenarios/` only when the helper creates a reusable multi-record graph
  or lifecycle that multiple tests, journeys, or future example scenarios can
  compose.
- Keep `repository.ts` only when the package has a memory repository or another
  package-local repository test double.

A package-local scenario should stay inside the owning package boundary. It may
compose the package service, memory repository, audit testing helpers, and
provider fakes that are already public testing surfaces. It should not deep
import another package's private implementation files, bypass the service for
audited lifecycle writes, or become a cross-product journey.

Examples are one step above package-local scenarios. `@repo/examples` may
compose public `@repo/<owner>/testing` surfaces and package services into a
complete graph, then return a `ResolvedExample` with resource references and
cleanup hints. It should not write files, expose CLI commands, seed databases
directly, or execute cleanup. A future seed/materializer command can consume
the resolved graph and own those operator concerns.

Use these current examples as the standard:

- `@repo/documents/testing`: parsed text document graph.
- `@repo/evidence/testing`: supported claim with citation/source.
- `@repo/exports/testing`: completed Markdown export with storage and audit.
- `@repo/agents/testing`: completed run with tool invocation, approval, step,
  and artifact.
- `@repo/chat/testing`: private transcript with stream and assistant response.

When a generated durable package does not yet have a meaningful scenario,
document the intended first scenario in the README or product docs instead of
adding an empty `src/testing/scenarios/` directory.

### First-Use Documentation Contract

Packages with executable behavior should make their smallest useful,
provider-free operation reproducible from the package README. Keep the recipe
small, but make these six facts explicit:

1. import only from the declared package root and public testing subpaths;
2. exercise the smallest useful operation through the real package service;
3. keep Effect execution at the calling test, process, CLI, or framework edge;
4. name the package-owned memory repository, fake provider, or other testing
   substitution;
5. state which persistence mode and external side effects the composition
   selects; and
6. assert one observable result that proves the package behavior ran.

Use a checked test or focused outside consumer as the source of confidence for
the recipe. Durable-package generator output keeps its canonical README recipe
identical to a generated unit test and executes the rendered fixture through
`pnpm generators:check`. Hand-written reference recipes should be exercised
through source and production-condition exports when those modes materially
affect the public package boundary.

Do not turn this into a repository-wide Markdown-fence framework or
mechanically rewrite every package README. Add the contract when a package
first owns executable behavior or when its public API next changes.

## Where Test Helpers Belong

- `packages/db/src/testing`: typed database factories and DB-specific test
  builders. Import from `@repo/db/testing` instead of re-declaring auth-backed
  identity objects in tests. Prefer `buildUser(...)` for terse valid records and
  `userBuilder().email(...).build()` when the setup should read like a
  scenario. Keep the public export in `packages/db/src/testing/index.ts`, with
  implementation files split by helper type and entity.
- `packages/auth/src/**/*.unit.test.ts`: auth policy and actor-context tests
  should live beside the helpers they cover. Keep Better Auth server integration
  tests in `*.int.test.ts` files, load the worktree harness env, and create real
  Better Auth-backed records through the current worktree database.
- `packages/api/src/**/*.unit.test.ts`: API route and module tests should live
  beside the Hono app or domain module code they exercise. Modules that emit
  audit should use package-local memory audit repositories for fast service
  tests.
- `packages/journeys/src/journeys`: cross-package e2e journeys that prove a
  full product flow through the running API. Put reusable journey steps in
  `packages/journeys/src/steps`, keep runtime helpers such as `env.ts` and
  `api-client.ts` directly under `packages/journeys/src`, and use direct
  database access only for setup, cleanup, or verifying durable side effects
  without API visibility.
- `packages/journeys/src/flows`: composable e2e flow primitives. Use flows for
  reusable scenario blocks such as creating an organization admin with a
  workspace, building a chat transcript, exercising an agent lifecycle, or
  asserting audit actions. Flow functions should return typed Effects and should
  compose `src/steps/*` calls instead of duplicating HTTP details in journey
  tests.
- `packages/documents/src/testing`: document memory repositories, deterministic
  parser helpers, and document test constants. Use these helpers for lifecycle
  service tests instead of hand-assembling document/version/parse-run graphs.
  Parser behavior should have dedicated parser unit tests, while service tests
  should assert durable state, audit events, failure transitions, and rollback
  behavior for transaction-aware parse lifecycle transitions.
- `apps/app/test-support`: product app render helpers and browser-flow fixtures
  once they are needed.
- `apps/web/test-support`: marketing/docs web render helpers and browser-flow
  fixtures once they are needed.
- Package-local helpers should stay close to the package. Promote to a shared
  package only after multiple packages depend on the same behavior.

## Browser And E2E Tests

API e2e tests live in `apps/api/src/e2e` and use Vitest against the running API
over HTTP. They should call public endpoints directly instead of shelling out to
the CLI. The CLI has its own tests for argument parsing and output behavior.
Cross-package journeys live in `packages/journeys` and use the same principle:
the product actions happen through the public API, while harness-managed DB
access is reserved for fixture setup, cleanup, and durable side-effect checks
such as audit history.

Use available computer control or the repository browser runner while
implementing browser-facing work to inspect the application at
`HARNESS_APP_URL` and related canonical worktree URLs. Check at least the
intended happy path, empty state, authorization boundary, console, network
failures, and accessibility-relevant interaction. Keep this exploratory pass
distinct from the committed e2e suite so future agents can reproduce the
load-bearing behavior without inheriting an interactive session.

Journey files should stay thin. Prefer this layering:

```text
src/api-client.ts    typed HTTP caller for the running API
src/assertions.ts    typed response decoding and assertion failures
src/steps/*          single API or durable-verification primitives
src/flows/*          reusable scenario blocks composed from steps
src/journeys/*       e2e narratives with final expectations
```

Do not skip the API by importing package services in journeys. If a journey
needs data that has no API surface yet, read it directly only as a verification
or fixture concern and keep that access inside a step or flow helper.

Deny-path journeys belong here when a caller can pass transport middleware but
must fail service-layer action authorization. Use an API key, session, agent, or
workflow actor that has the coarse route permission but lacks the product action
permission, assert the stable HTTP error shape, and verify no durable side
effect occurred where practical. Register stable deny journey ids in the action
coverage catalog only after the target package already owns service-layer access
checks.

The product-domain generator creates a starter journey for every generated
domain. Keep that journey as the first cross-package proof path, then expand it
only when the domain owns real lifecycle behavior. Product-domain journeys
should keep API calls public, keep reusable calls in `packages/journeys/src/steps`,
and verify audit events or other durable side effects that prove the package
service actually ran.

Run API e2e tests with the root command:

```bash
pnpm test:e2e
```

The API e2e runner reuses an already-running API service when `/health`
responds as the API. If the API is not running, it starts only the API service
behind the worktree portless URL for the duration of the e2e run, then tears
down that managed service. The command runs through `pnpm harness exec`, so
`HARNESS_API_URL` and database/auth env come from the current worktree runtime
files. API e2e helpers also read `.harness/local/resolved.env` as a fallback
for filtered workspace runs after `pnpm db:setup`. API e2e tests should
provision fresh scenario users, organizations, and API keys through package
helpers, then exercise behavior through public HTTP endpoints.

The journeys package follows the same managed-service pattern. Its `test:e2e`
script reuses an already-running API when `/health` responds and otherwise
starts the API behind the worktree portless URL for the test run.
The root `pnpm test:e2e` command runs e2e workspaces serially so managed
service runners do not compete for the same worktree service names or ports.

Do not add a browser automation suite speculatively. A ready Linear issue must
name the real browser workflow and the failure it protects. HAR-60 is the first
planned generic-application completion flow. When its prerequisites are ready,
choose the browser runner in that issue, keep the suite application- or
domain-owned, and expose it through `test:e2e`. Pass through the runner's env
plus `HARNESS_*` variables so the suite uses worktree-specific application URLs,
browser state, and profiles. The suite must emit actionable failure artifacts
without secrets and must not depend on a developer's ordinary browser profile.

The committed app e2e suite has one authoritative browser driver: the exact
`agent-browser` dependency in `apps/app/package.json`. The runner preflights and
reports the repository-managed native binary and rejects any version other than
the adapter's supported version before it starts services. A host-global
`agent-browser` remains useful for interactive verification, but its version and
availability do not select the committed suite's driver. Inspect the committed
driver directly with:

```bash
pnpm --filter app browser:driver --version
```

Browser sessions use worktree-provided profiles plus a unique session namespace.
Actions should use native accessible role or label locators and observable page
or network waits. Do not add DOM-evaluation click/fill helpers or fixed sleeps.
Every driver command has a bounded caller-side deadline. The deadline terminates
the CLI child invocation and bounds how long the test runner waits; it does not
prove that agent-browser's persistent daemon exited. Stale-session and profile-lock
failures are reported immediately and are never replayed. Session cleanup attempts
a bounded close for the isolated namespace, then always attempts to remove only its
owned profile and reports a profile-cleanup failure. The committed adapter requests
a one-hour daemon idle shutdown so ordinary multi-session gaps do not use a short
auto-shutdown window. That idle setting is a fallback, not proof that a timed-out
command terminated the daemon or that no daemon remains.

Driver and runner failures are structured and redact command output, arguments,
and configuration values. Preserve the categories `tool-version`,
`configuration`, `launcher-service`, `stale-session-profile-lock`,
`locator-actionability`, `command-timeout`, and `page-framework`;
configuration failures name the required harness variable and
`pnpm runtime:setup` remediation, while launcher or managed-service failures
must not be collapsed into a locator error. Run the focused interaction
regressions once or twenty consecutive times with:

```bash
pnpm --filter app test:e2e:browser-interactions
pnpm --filter app test:e2e:browser-interactions:repeat
```

The repeat command covers both the API-key acknowledgement checkbox by its
accessible label and the reference-organization selector by its
`menuitemradio` role. It provisions and cleans an isolated scenario and browser
profile for every run.

## Expectations For Agents

- Add tests when changing behavior.
- Add deterministic tests for runtime naming, env merge order, redaction, and
  resource isolation.
- Use `vi.mock` sparingly. Prefer explicit dependency injection when a
  dependency is naturally part of the harness boundary.
- Do not add Jest, Mocha, or another unit test runner without documenting the
  exception first.
