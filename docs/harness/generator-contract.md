# Generator Contract

Generators are part of the harness architecture. They do not just create files.
They declare the intended role of a package or module, create only the rails
valid for that role, and explain the next scaling move before an agent writes
domain-specific code.

The contract is:

```text
generator = compiling structure + package status + decision checklist + scaling rule
```

Generated output should make these facts obvious:

- what the generated module owns;
- what public interface the generated module exposes;
- which implementation folders are valid now;
- which folders are intentionally absent;
- what command or manual upgrade adds the next layer when behavior exists; and
- what verification command proves the generated shape still matches the
  current standard.

Generated output must also state its intended distribution role from
[`template-distribution.md`](./template-distribution.md). A newly generated
workspace remains visibly unclassified in `pnpm invariants:report` and fails
`pnpm architecture:check` until the owning change adds it to
`repository.classification.json`. A generator role such as `durable-primitive`
describes implementation shape; it does not by itself mean the package belongs
in the kernel or is ready for registry distribution.

Generated package exports start runtime-free because the starter shapes own no
env, provider SDK, database singleton, or framework composition. A durable
package starts with both `.` and `./testing` in that role. The owning change
must classify every generated export when it adds the workspace to
`repository.classification.json`. Reclassify an export as `runtimeAdapters` or
`framework` in the same change that introduces that boundary, and prove the
rendered fixture with `pnpm generators:check` plus `pnpm architecture:check`.

If a generated file looks complete while still needing product decisions, the
generator is misleading. Prefer explicit rails and TODO decisions over fake
completeness.

## Core Ladder

Use the same data-helper ladder everywhere:

```text
builder -> factory -> scenario -> example -> future seed/materializer
```

Each step has one job.

| Step | Home | Owns | Does Not Own |
| --- | --- | --- | --- |
| Builder | `packages/<owner>/src/testing/builders/` | Fluent, readable setup for package-local data. | Cross-package graphs, durable writes hidden behind `.build()`. |
| Factory | `packages/<owner>/src/testing/factories/` | Terse valid records, service inputs, and package-local defaults. | Scenario orchestration or external resources. |
| Scenario | `packages/<owner>/src/testing/scenarios/` | Reusable package-local lifecycle graphs once they exist. | Cross-product orchestration, API journeys, seed execution. |
| Example | `packages/examples` | Complete local/development application graphs composed from public package testing surfaces. | CLI commands, file writing, database seeding, cleanup execution. |
| Future seed/materializer | Future dedicated consumer | Environment guardrails, idempotency, persistence, and cleanup execution from a resolved example. | Demo facts or package-local testing helpers. |

Do not skip levels because a future product might need them. Create the next
level only when the current one is real and tested.

## Generator Responsibilities

Every generator must produce these four things.

### 1. Compiling Structure

Generated output should typecheck and run its starter tests immediately after
dependencies are installed. A generator may emit TODO rails, but it must not
emit intentionally broken TypeScript or empty import paths.

Durable-package output also includes one **First useful operation** recipe that
uses only declared root and testing exports. The rendered README fence must be
the same source as its generated unit test. `pnpm generators:check` materializes
that package, compiles it, builds production declarations, typechecks the
production export condition, and runs the recipe. This is a focused generator
contract, not a general Markdown-fence testing system.

The expensive rendered-workspace process fixture is the cached root Turbo task
`//#generators:process-check`. `pnpm generators:check` still runs the generator
TypeScript and structural snapshot checks directly before invoking that task.
The process task declares the repository's complete default input set and no
outputs: any unignored source, template, dependency, shared configuration,
command, fixture, or verification change invalidates reuse conservatively.
The wrapper also hashes the current operating system and architecture so a
remote cache artifact cannot substitute one platform's proof for another.
Missing or corrupt local cache evidence executes the process proof again. A
warm identical input hash may replay the successful task result, but no remote
cache is required and the proof remains inside `ci:pr` and exact-head signoff.
The task wrapper appends one secret-free `generator-proof-timing` record with
the pre-run commit, task hash, duration, and `executed` or `cached` outcome. It
fails without recording when `HEAD` changes before the proof finishes, so the
record cannot claim evidence for unchecked source. Repository health reports
that result so a fast no-op execution cannot masquerade as a cache hit. The
wrapper identifies its summary by the expected root proof task, so an unrelated
concurrent Turbo run cannot make a successful proof ambiguous; multiple
matching proof summaries still fail closed.

The generated-workspace install is cache-first, not cache-only. Its cold pass
uses pnpm's preferred-offline mode so a fresh worktree may resolve missing
registry metadata for the exact declared versions. Its immediate warm pass
uses strict offline mode against the same isolated state, proving that no
second network request is required. Every pnpm command uses fixture-local home,
cache, config, data, store, and empty user/global npm config paths under an
allowlisted environment. The allowlist retains only basic process settings and
standard proxy and certificate routing; npm registry credentials and ambient
npm configuration remain excluded. Source-checkout `node_modules/.bin` entries
are removed from the fixture `PATH`, while system and Corepack paths remain
available. The fixture still ignores dependency lifecycle scripts and never
reuses parent-checkout `node_modules`, npm credentials, or runtime state.

### 2. Status

Generated packages and modules must state their role in a local README or
`AGENTS.md`. Use one of these statuses when possible:

- `incubator`;
- `provider-shell`;
- `durable-primitive`;
- `app-owned domain`;
- `transport adapter`;
- `tool adapter`;
- `workflow module`;
- `example scenario`.

Status prevents placeholder modules from looking accidentally complete.

### 3. Decision Checklist

Generated docs should ask the questions the generator cannot answer:

- What durable state does this module own?
- Is this provider plumbing, a durable primitive, an app-owned domain, a
  transport adapter, or a tool adapter?
- Does it need audit, access, storage, queues, workflows, documents, AI,
  evidence, exports, or payments?
- Which action id owns the product capability?
- What is the first end-to-end proof path?
- What is the one product state transition, and does it need all-or-nothing
  audit?
- Does this package need builders, factories, scenarios, examples, or future
  seed/materializer support?
- Which docs must change with the code?

### 4. Scaling Rule

Generated docs must say how to add the next layer. Examples:

```text
No src/testing/scenarios/ yet.
Add it only after this package owns a reusable multi-record lifecycle graph.

No src/tools/ yet.
Use pnpm gen tool only after the product action is named.

No service/transactions/ yet.
Add it only when one product state transition needs all-or-nothing audit.

No packages/examples entry yet.
Add an example only after package-local scenarios are stable enough to compose.
```

The scaling rule is the most important part of the contract. It is what keeps
the generated shape small without leaving the next move ambiguous.

## Current Generators

The root command is the supported process boundary. `pnpm gen --help` prints
the same named-argument surface:

```sh
pnpm gen package --args name=<package-name>
pnpm gen product-domain --args name=<domain-name>
pnpm gen api-module --args name=<plural-module-name>
pnpm gen workflow-module --args name=<workflow-name>
pnpm gen tool --args packageName=<owner>,toolId=<domain.tool-name>
```

Supplying named arguments makes the run non-interactive. Package `kind`
defaults to `durable-primitive`; API `singular` is derived from `name`; tool
`fileName` is derived from the final tool-id segment, `description` is a visible
TODO, and `needsApproval` defaults to `false`. Optional overrides belong in the
same comma-delimited `--args` value. Exit status `0` means every action
completed; prompt, validation, collision, template, function-action, and
modify-action failures return nonzero.

### `pnpm gen package`

Use this for reusable packages that need an explicit package boundary.

#### `kind=incubator`

Owns:

- a reserved package boundary;
- package status;
- a minimal public export;
- a starter unit test.

Generates:

```text
packages/<name>/
  AGENTS.md
  README.md
  package.json
  src/index.ts
  src/index.unit.test.ts
  tsconfig.json
  tsconfig.build.json
  vitest.config.ts
  vitest.unit.config.ts
  vitest.int.config.ts
```

Intentionally absent:

- `src/service/`;
- `src/repository/`;
- `src/testing/`;
- `src/audit/`;
- `src/queues/`;
- `src/tools/`;
- `src/service/transactions/`.

Scaling rule: graduate to `durable-primitive` shape only after the first real
lifecycle is named.

#### `kind=provider-shell`

Owns:

- provider constants;
- environment contracts;
- SDK client factories;
- templates or static provider metadata.

Generates the same minimal package shell as an incubator, with provider-specific
README guidance.

Intentionally absent:

- Effect service;
- repository;
- audit;
- queues;
- transactions;
- fake provider behavior that does not correspond to real operations.

Scaling rule: add an Effect-backed provider service only when the package owns a
real remote operation with typed failures, such as send, upload, delete,
checkout, verify, or publish.

#### `kind=durable-primitive`

Owns:

- reusable package behavior;
- typed errors;
- service interface;
- repository interface and memory adapter;
- package-local testing builders and factories.

Generates:

```text
packages/<name>/src/
  errors.ts
  index.ts
  repository/
    index.ts
    memory.ts
    types.ts
  service/
    factory.ts
    index.ts
    types.ts
  testing/
    builders/
      index.ts
      <name>.ts
    factories/
      index.ts
      <name>.ts
    index.ts
    types.ts
```

Intentionally absent:

- `src/testing/scenarios/`;
- `src/audit/`;
- `src/queues/`;
- `src/tools/`;
- `src/service/transactions/`;
- DB schema, migrations, and Drizzle repository.

Scaling rule:

- add `src/testing/scenarios/` only after a reusable package-local lifecycle
  graph exists;
- add `src/audit/` only with real product-visible audit events;
- add `src/queues/` only with real queue payloads or handlers;
- add `src/tools/` through `pnpm gen tool` after an action is named;
- add `src/service/transactions/` only for a single authoritative product state
  transition requiring all-or-nothing audit.

Verification:

```sh
pnpm generators:check
pnpm workspace:check
pnpm architecture:check
pnpm --filter @repo/<name> test:unit
pnpm --filter @repo/<name> typecheck
```

### `pnpm gen product-domain`

Use this for an app-owned product slice that needs an owning package, API
adapter, action manifest, audit vocabulary, journey proof, and product docs from
the first slice.

Owns:

- product-domain rails;
- package service starter;
- API adapter starter;
- action manifest starter;
- access checklist;
- audit starter;
- journey starter;
- product docs.

Generates:

```text
packages/<domain>/
  AGENTS.md
  README.md
  package.json
  src/
    actions.ts
    actors.ts
    audit/
      actions.ts
      index.ts
      recorders.ts
    dependencies.ts
    errors.ts
    index.ts
    repository.ts
    service.ts
    <domain>.ts
    testing/
      builders/
      factories/
      index.ts
      records.ts
      repository.ts

packages/api/src/modules/<domain>/
packages/journeys/src/steps/<domain>.ts
packages/journeys/src/journeys/<domain>.e2e.test.ts
docs/products/<domain>/
```

Intentionally absent:

- DB schema and migrations;
- `src/tools/`;
- `src/testing/scenarios/`;
- `src/service/transactions/`;
- `packages/examples` entries;
- seed/materializer behavior;
- real provider adapters;
- workflow modules unless generated separately.

Scaling rule:

- replace the starter lifecycle with the domain's real first lifecycle before
  broadening the public interface;
- use `pnpm gen tool` after an action needs an AI/agent-callable adapter;
- add package-local scenarios only after the domain has a reusable lifecycle
  graph;
- add example composition only after package-local scenarios are stable enough
  to compose;
- add DB schema, cleanup, builders, Drizzle repository, and integration tests in
  a deliberate durability slice;
- add transactions only after filling the transaction matrix and identifying one
  product state transition that needs all-or-nothing audit.

Verification:

```sh
pnpm generators:check
pnpm workspace:check
pnpm architecture:check
pnpm openapi:generate
pnpm openapi:check
pnpm actions:check
pnpm --filter @repo/<domain> test:unit
pnpm --filter @repo/<domain> typecheck
pnpm --filter @repo/api test:unit
pnpm --filter @repo/journeys typecheck
```

### `pnpm gen api-module`

Use this for app-owned API modules or transport adapters around existing package
behavior.

Owns:

- Hono/OpenAPI route adapter;
- request and response schemas;
- route-error mapping;
- local API module tests;
- app route wiring.

Does not own:

- reusable package state;
- Drizzle schema;
- provider SDK calls;
- product authorization rules that must also apply to tools, workflows, agents,
  CLI, SDK, or direct service callers.

Scaling rule: if the module starts coordinating reusable durable behavior,
extract or compose an owning package instead of growing persistence inside the
API module.

### `pnpm gen workflow-module`

Use this for durable or scheduled workflow modules under `packages/workflows`.

Owns:

- module-local starter status and closure guidance;
- workflow module schema;
- workflow step starter;
- workflow tests;
- starter wiring.

Does not own:

- product persistence duplicated from domain packages;
- module-local dependency services before a step owns real IO;
- API route behavior.

Scaling rule: workflow steps should call package services for product behavior.
Add module-local adapters only when workflow-specific IO exists.
The generated README classifies the module as `workflow starter scaffolding`
inside the already classified `@repo/workflows` workspace. It intentionally
declares action, audit, dependency, and journey rails absent until a named
product operation owns those responsibilities.

### `pnpm gen tool`

Use this for product-owned AI SDK tools inside an existing package.

Owns:

- one co-located tool descriptor;
- direct Effect execution test;
- AI SDK adapter test;
- package export wiring for the tool.

Generates:

```text
packages/<owner>/src/tools/<tool>.ts
packages/<owner>/src/tools/<tool>.unit.test.ts
packages/<owner>/src/tools/index.ts
```

Does not own:

- audit behavior;
- queue behavior;
- tool-set composition;
- agent registration;
- action coverage catalog entries;
- journey proof.

Scaling rule: after generating the tool, link it from the owning action
manifest, add stable tool metadata to the action coverage catalog, and add a
journey proving agent/tool execution when the tool surface is public.

## Future Generators

These are not implementation commitments yet. They are reserved contracts so the
shape is clear before we add more generator breadth.

They are deliberately docs-only today. Do not add `turbo/generators`
registrations, templates, or command aliases for them until the hand-written
package scenarios and `packages/examples` scenario directories have repeated
enough to justify automation.

### Future `pnpm gen scenario`

Intent: create package-local lifecycle graph rails.

Use it only after a package has real builders, factories, and a named reusable
lifecycle graph. The generated scenario should live under the owning package's
public `./testing` surface so other package tests, examples, and journeys can
compose it without deep imports.

The generated scenario should own:

- a package-local scenario function with typed input and output;
- a scenario unit test that proves the graph is coherent;
- `resources` and `cleanupHints` metadata when the scenario creates durable
  records; and
- public `src/testing/scenarios/index.ts` and `src/testing/index.ts` exports.

Likely shape:

```text
packages/<owner>/src/testing/scenarios/
  index.ts
  <scenario>.ts
  <scenario>.unit.test.ts
```

It must not create:

- cross-package examples;
- `packages/examples` entries;
- journeys;
- API routes;
- DB schema or migrations;
- repository implementations;
- transaction runners; or
- seed/materializer commands.

Verification for the eventual generator should include the owning package unit
tests, `pnpm generators:check`, and a snapshot proving no empty capability
folders were emitted.

### Future `pnpm gen example`

Intent: create complete example graph rails inside `packages/examples`.

Use it only after the involved packages expose public testing scenarios or
stable public services that can produce a complete local/development graph. The
generated example should be selectable only when it is complete by construction.

The generated example should own:

- catalog metadata in `definition.ts`;
- the public `create...ExampleEffect` constructor in `example.ts`;
- deterministic `ResolvedExample` graph construction in `graph.ts`;
- scenario-local DB composition proof helpers under `testing/`; and
- public scenario exports without changing the root package into a command
  surface.

Likely shape:

```text
packages/examples/src/scenarios/<example>/
  index.ts
  definition.ts
  example.ts
  graph.ts
  testing/
    assertions.ts
    db-composition.int.test.ts
    materialize.ts
    readback.ts
```

It must not create:

- files, receipts, or previews;
- CLI, harness, or seed commands;
- cleanup executors;
- DB schema or migrations;
- product API routes;
- package-local factories that belong in the owning package; or
- incomplete optional graph branches that consumers must fill in later.

Scenario-local `testing/materialize.ts` may write local test data through real
package services for the integration proof. That test helper must stay out of
runtime exports and must not become a reusable seed/materializer API.

Verification for the eventual generator should include `@repo/examples` unit
and integration tests, `pnpm generators:check`, and a snapshot proving the
scenario directory has `definition.ts`, `example.ts`, `graph.ts`, and
scenario-local testing helpers without adding command behavior.

### Future Seed/Materializer

A future seed/materializer is a consumer of `@repo/examples`, not a replacement
for it.

This is future adapter work, not part of `pnpm gen scenario` or
`pnpm gen example`. It should be designed only when local/development state
needs a real operator workflow.

It may own:

- local/development environment guardrails;
- target selection;
- idempotency keys;
- persistence through package services or API surfaces;
- cleanup execution from resolved-example hints;
- optional seed run records.

It must not own:

- demo facts;
- package-local factories;
- package-local scenarios;
- example selection that can produce incomplete graphs.

## Capability Folder Rules

Capability folders are opt-in. Generators should not create empty folders.

| Folder | Create When | Do Not Create For |
| --- | --- | --- |
| `src/audit/` | The package emits real product-visible audit events. | Placeholder future audit. |
| `src/queues/` | The package publishes or handles real queue events. | A possible async plan. |
| `src/tools/` | A named action needs an AI/agent-callable adapter. | Generic future agent support. |
| `src/testing/scenarios/` | A reusable package-local lifecycle graph exists. | One plain record or a factory shortcut. |
| `src/service/transactions/` | One authoritative product transition needs all-or-nothing audit. | General repository grouping or provider work. |
| `src/providers/` | The package owns provider-specific IO adapters. | Plain constants or unused SDK setup. |

When a generator adds one of these folders, it should also add tests or docs
that prove the folder owns real behavior.

## Snapshot And Dry-Run Expectations

Generator changes should be tested as shape changes. `pnpm generators:check`
should prove:

- incubator packages stay minimal;
- provider shells stay plain;
- durable primitives get builders and factories but no empty scenarios;
- durable primitives get one executable first-use recipe through public
  package exports;
- product domains get package, API, journey, action, audit, and docs rails;
- product domains do not get DB schema, tools, scenarios, transactions,
  examples, or seed/materializer code by default;
- tool output keeps action-catalog and journey closure explicit and manual while
  generating the checklist, direct execution test, and AI SDK adapter test;
- workflow modules declare starter-scaffolding status and do not generate
  action, audit, dependency, or journey rails before a product operation owns
  them;
- generated READMEs state status, decision checklist, intentionally absent
  folders, and scaling rules;
- generated output remains Knip-visible where tests or package entrypoints are
  created.

Use `pnpm generators:check:update` only when the generated shape intentionally
changes.

## When Reference Code Moves Ahead

Generators should teach the current standard. If hand-written reference code
moves ahead of generator output, update the generator before using it for more
work.

Signals that the generator is stale:

- generated files require the same manual cleanup every time;
- generated docs point at old package names or deprecated command gates;
- generated scenarios, actions, or journeys do not match the current package
  shape;
- generated packages create empty folders;
- generated package tests are missing Knip entrypoints;
- generated output bypasses the current access, action, audit, transaction, or
  journey standards.

The standard is not that generators finish a product. The standard is that a new
agent can tell what the module owns, what is intentionally absent, and what the
next correct move is without reading chat history.
