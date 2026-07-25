# Product Domain Generator

The product-domain generator is the high-level generator for a new product
slice. It sits above the existing package, API module, workflow module, and
tool generators. Its job is to create the rails for a product domain without
pretending to understand the product's business logic.

Read `docs/harness/generator-contract.md` first for the repository-wide
generator contract. This document specializes that contract for product-domain
slices.

Use it when a domain is expected to own product behavior across multiple
boundaries:

```txt
package service
  -> API adapter
  -> action manifest
  -> access decision checklist
  -> audit vocabulary
  -> tool decision rails
  -> journey/e2e path
  -> product docs
  -> database/migration checklist
```

Do not use it for tiny route additions, provider-only plumbing, or one-off test
fixtures. Use the smaller generators for those changes.

## Goal

The generator should make the correct structure obvious before an agent or
developer writes domain-specific code. It should create a compiling, boring,
opinionated starter slice that teaches the repo standard:

- durable behavior belongs in an owning `packages/<domain>` workspace;
- product capabilities belong in package-local action manifests;
- action manifests declare permission metadata, but package services still own
  real access enforcement before sensitive work;
- HTTP behavior belongs in a thin `packages/api/src/modules/<domain>` adapter;
- cross-package proof belongs in `packages/journeys`;
- product docs belong in `docs/products/<domain>`;
- audit, tools, queues, and workflows are explicit capability folders, not
  hidden side effects;
- API key middleware is a coarse transport gate. It does not replace
  `@repo/access` checks for tools, workflows, agents, CLI, SDK, cron, or direct
  service callers;
- tools are product-owned adapters: generate them with `pnpm gen tool`, keep
  them under `packages/<domain>/src/tools/`, and link them from
  `src/actions.ts` with structured tool surfaces;
- tool/action/journey closure is deliberate; read
  `docs/harness/tool-action-journey-closure.md` before adding tool-linked
  action surfaces or making journey coverage required;
- database work is deliberate and reviewed instead of guessed by a generator.
- transaction work is explicit: generated docs should ask for the single
  product state transition, whether all-or-nothing audit is required, and where
  the transaction runner belongs before code is written.
- the data-helper ladder is explicit:
  `builder -> factory -> scenario -> example -> future seed/materializer`.
  Product domains start with builders and factories; scenarios, examples, and
  seed/materializer behavior are separate scaling moves, not empty generated
  placeholders.
- future generator placeholders are docs-only: `pnpm gen scenario` would add
  package-local lifecycle graph rails later, and `pnpm gen example` would add a
  complete graph under `packages/examples` later. Neither should be treated as
  part of the product-domain generator until the package owns real scenario or
  example behavior.

The generator should not invent business rules, table designs, final access
policies, or provider behavior.

## Command Surface

Primary interactive command:

```sh
pnpm gen product-domain
```

Primary non-interactive command:

```sh
pnpm gen product-domain --args name=sec1
```

The first version should require only `name`. The name should follow the same
normalization rules as other generators: lowercase letters, numbers, and single
dashes.

Later versions may accept optional arguments:

```sh
pnpm gen product-domain --args name=sec1,route=questionnaires,withTools=true,withJourney=true
```

Optional arguments must never create non-compiling code. If a capability cannot
be generated safely, generate documentation and TODO rails instead.

Named arguments make the command non-interactive. Run `pnpm gen --help` for the
complete generator surface and defaults. A successful exit means every
generator action completed.

## Generated Shape

For `name=sec1`, the starter shape should look like this:

```txt
packages/sec1/
  AGENTS.md
  README.md
  package.json
  src/index.ts
  src/actors.ts
  src/actions.ts
  src/errors.ts
  src/service.ts
  src/repository.ts
  src/dependencies.ts
  src/service.unit.test.ts
  src/audit/actions.ts
  src/audit/index.ts
  src/audit/recorders.ts
  src/testing/builders/index.ts
  src/testing/builders/sec1.ts
  src/testing/factories/index.ts
  src/testing/factories/sec1.ts
  src/testing/index.ts
  src/testing/records.ts
  src/testing/repository.ts
  tsconfig.json
  tsconfig.build.json
  vitest.config.ts
  vitest.unit.config.ts
  vitest.int.config.ts

packages/api/src/modules/sec1/
  AGENTS.md
  index.ts
  schemas.ts
  route-errors.ts
  routes.ts
  routes.unit.test.ts

packages/journeys/src/journeys/sec1.e2e.test.ts
packages/journeys/src/steps/sec1.ts

docs/products/sec1/
  blueprint.md
  scenarios.md
  database.md
  durability.md
  flows.md
```

The generated package should follow the same broad structure as the workspaces
package: Effect-backed service, typed errors, repository boundary, package-local
action manifest, package-local audit helpers, package-local testing records,
builders, factories, memory repository helpers, local README, and local
`AGENTS.md`.

The generated API module should be adapter-only: parse input, attach auth
context, call the package service, map typed failures, and serialize output. It
should not duplicate package persistence or business rules.

The generated journey should prove one API-visible path through the running API
and verify at least one durable side effect. Generated journey steps must use the
shared `packages/journeys` API runtime or an explicit `JourneyApiClient` method;
they must not create local `fetch`, URL-building, API-key header, or JSON-error
helpers. The side-effect check may use direct database access only when no API
visibility exists yet, matching the journeys package contract.

## Generated Access Rails

Generated domains must make access decisions explicit without pretending the
generator can design the policy.

The generated action manifest should declare permission metadata for the
starter create/list capabilities. Those `requiredPermissions` entries are the
source-declared contract that `@repo/access` can read later; they do not enforce
authorization on their own.

The generated API adapter may keep a coarse API key middleware check such as
`organization:read` or `organization:write`. That protects the HTTP boundary,
but it is intentionally weaker than product authorization. Before a generated
domain owns a real sensitive read or mutation, the package service must decide
whether to add a `@repo/access` check keyed to the action id and resource being
protected.

Service-layer access checks should run before durable reads, product mutations,
required audit writes, storage uploads, provider calls, workflow starts, or
queue publishes. The deny path should return a typed, safe failure and prove no
downstream side effects occurred.

Generated templates should point developers at the decision without adding a
fake policy implementation:

- name the action id that owns the capability;
- keep `requiredPermissions` aligned with the resource vocabulary the service
  will pass to access;
- derive access actors from real caller context, not from `AuditActor`;
- inject read-only access readers when the package needs real policy facts;
- add unit tests for allow and deny paths before the sensitive operation mutates
  state; and
- add a journey deny path when API middleware can pass but service-layer access
  should deny.

## Generated Closure Rails

Generated package, product-domain, and tool files should point developers back
to `docs/harness/tool-action-journey-closure.md` instead of pretending a tool
surface is complete at generation time. The generated guidance should make four
follow-up facts obvious:

- which action owns the product capability;
- which package-local tool descriptor adapts that capability for AI SDK/agent
  execution;
- which action coverage catalog entry makes the tool surface checkable; and
- which agent/tool journey proves durable product state, audit, and agent
  ledger behavior.

Do not generate empty `src/tools/` folders from the product-domain generator.
Use `pnpm gen tool` only after the capability is named, then link the generated
tool from the owning action manifest and add the journey proof before tightening
checker enforcement around that tool surface.

## Scenario And Example Handoff

The product-domain generator creates product rails, not final durable scenario
or example implementations. It should keep these scaling moves explicit:

- `pnpm gen scenario` is a future docs-only placeholder for package-local
  lifecycle graph rails under `packages/<domain>/src/testing/scenarios/`.
- `pnpm gen example` is a future docs-only placeholder for complete
  local/development graph rails under `packages/examples/src/scenarios/<name>/`.
- Neither future generator seeds databases, writes files, executes cleanup, or
  creates operator commands.
- Seed/materializer behavior remains future adapter work that consumes
  `@repo/examples` after an example graph is complete.

Until those generators exist, document the intended first scenario in the
generated package README or product docs. Add `src/testing/scenarios/` manually
only when a reusable package-local lifecycle graph exists, and add a
`packages/examples` entry manually only after those public testing scenarios are
stable enough to compose.

## Default Generated Flow

The first generated flow should be intentionally small:

```mermaid
flowchart TD
  A["Journey fixture creates organization admin and workspace"] --> B["Journey calls product API"]
  B --> C["API route parses request and attaches auth context"]
  C --> D["Product package service runs use case"]
  D --> E["Service performs required access check before sensitive work"]
  E --> F["Repository records product state or starter in-memory state"]
  E --> G["Audit helper records product lifecycle event"]
  F --> H["API route returns response"]
  G --> I["Journey verifies audit side effect"]
```

The generated service can be a starter lifecycle such as `create<Domain>Record`
or `record<Domain>Event`. The name is less important than the shape: package
service first, API adapter second, journey proof third.

## Transaction Rails

Generated packages should not include transaction code by default. They should
include a blank transaction matrix and checklist rails that ask:

- What is the one product state transition?
- Does it need all-or-nothing audit?
- If yes, add `service/transactions/` beside the service logic that owns that
  transition.
- Do not put transaction runners in repositories.
- Do not wrap providers, queues, workflows, email, storage, Stripe, or AI calls
  in database transactions.
- If a transition stays fail-loud/non-atomic, is the reason documented in the
  matrix?

The generated package README and product durability doc should include a blank
matrix with one row per lifecycle transition:

```md
| State Transition | Service Method | Mode | Atomic Writes | External Work Outside Transaction | Tests |
| --- | --- | --- | --- | --- | --- |
| TODO | TODO | TODO | TODO | TODO | TODO |
```

Mode values are `transactional`, `fail-loud/non-atomic`,
`external-work-only`, and `read-only`.

The package should add transaction code only after a concrete lifecycle
transition exists. The deciding question is: is there one authoritative product
state transition where the durable row changes, required audit event, and future
outbox row must commit or roll back together? If yes, the owning package service
gets `service/transactions/`; if no, keep fail-loud audit in the normal service
flow and document the tradeoff.

When a domain becomes DB-backed, its Drizzle repository should accept
transaction-capable executors and include a guard test proving it can be
constructed inside `runDatabaseTransactionEffect`. Repository modules still stay
boring and must not own transaction runners.

Transaction-aware domains should include DB-backed tests proving:

- success commits product rows and required audit together;
- required audit failure rolls back the matching product rows;
- provider, parser, AI, queue, workflow, email, Stripe, and webhook calls do not
  run inside the transaction.

Use `docs/harness/transactional-lifecycle-process.md` when upgrading generated
rails into a real transaction-aware package.

## Capabilities

The generator should create capability folders only when they contain real
starter behavior.

### Access

Do not generate a package-specific `@repo/access` policy implementation before
the domain has a concrete sensitive operation. The generated starter should
teach the decision points:

- API middleware gates the HTTP route with coarse organization permissions;
- `src/actions.ts` declares the product action and required permission
  metadata;
- the package service owns the real access check when the capability becomes
  sensitive or appears on non-API surfaces;
- deny-path unit tests must prove service-layer access fails before repository,
  audit, storage, provider, queue, or workflow side effects; and
- cross-package journeys should include at least one deny path when a caller can
  pass the transport gate but lacks the action-specific permission.

When adding real access behavior, derive an `AccessActorInput` from the caller's
authorization context. Users, API keys, agents, workflows, and system actors
need different policy facts. Do not convert from `AuditActor`, and do not make
the API route the only place that knows the permission rule.

### Actions

Product domains should get a package-local `src/actions.ts` file by default.
The starter manifest should declare the generated create/list capabilities, use
structured API surface references, and link the create mutation to the starter
journey id. Permission requirements should use the same resource vocabulary the
future service-layer access check will evaluate. The generator should also wire
that package manifest into the root `actions.manifest.ts` file and add the
starter journey id to the repo action coverage catalog.

This is source-code visibility only. The action manifest should not execute
business logic, import routes, call repositories, authorize requests, or replace
the package service.

When a generated domain later exposes a capability as an AI/agent tool, the
owning action must add a structured tool surface and `tool` metadata:

```ts
surfaces: [
  { operationId: "createSec1Record", type: "api" },
  { id: "sec1.record.create", toolName: "sec1_record_create", type: "tool" },
],
tool: { id: "sec1.record.create", toolName: "sec1_record_create" },
```

The tool surface is not complete until the concrete tool descriptor is included
in the action coverage catalog and a journey proves the agent/tool path.
Use `docs/harness/tool-action-journey-closure.md` as the checklist for that
follow-up; the product-domain generator creates rails, not proof that an
agent-callable tool actually works.

### Audit

Product domains should get package-local audit scaffolding by default:

```txt
packages/<domain>/src/audit/actions.ts
packages/<domain>/src/audit/index.ts
```

The starter service should emit one product-visible audit action and fail
loudly if audit recording fails. This keeps audit as a product contract instead
of optional logging.

Because the generated starter repository is memory-backed and intentionally
non-transactional, the starter service carries an
`architecture-allow required-audit-outside-transaction` comment. Remove that
comment when replacing the starter lifecycle with a DB-backed transaction
runner, or keep it only when the package README and durability doc explicitly
document the fail-loud/non-atomic tradeoff.

### Tools

The generator may optionally create one product-owned AI SDK tool starter:

```txt
packages/<domain>/src/tools/example.ts
packages/<domain>/src/tools/example.unit.test.ts
```

The tool should import the `@repo/tools` primitive and remain co-located with
the product package. It should not be registered globally or wired into agents
automatically.

Current generator behavior is intentionally rails-first: `pnpm gen
product-domain` documents the tool path, while `pnpm gen tool` creates the
actual product-owned tool file when the capability is known. After running the
tool generator:

- keep the tool under `packages/<domain>/src/tools/`;
- call the owning package service from the tool;
- do not import API routes, app runtime, or private repositories from other
  packages;
- update `packages/<domain>/src/actions.ts` with the structured `tool` surface
  and `tool` metadata;
- add concrete tool descriptor metadata to the action coverage catalog once
  stable;
- add an agent/tool journey proving the tool invocation creates the expected
  durable state and audit events.

### Queues

Do not generate `src/queues/` by default. Add queue scaffolding only when the
domain owns an asynchronous topic or handler from day one.

### Workflows

Do not generate workflow modules by default. If a product domain needs durable
long-running work, use `pnpm gen workflow-module` after the domain service has a
real operation for the workflow to call.

## Database Strategy

The product-domain generator should not create live Drizzle schema or
migrations in its first version. Database shape is too domain-specific, and a
wrong generated schema spreads quickly.

Instead, generate `docs/products/<domain>/database.md` for data-model notes and
`docs/products/<domain>/durability.md` with a concrete upgrade checklist:

```txt
- Add Drizzle schema in packages/db/src/schema/<domain>.ts.
- Export the schema from packages/db/src/schema/index.ts.
- Add relations in packages/db/src/schema/relations.ts if needed.
- Add DB testing builders and factories in packages/db/src/testing.
- Add cleanup fields and delete ordering in packages/db/src/testing/cleanup.ts.
- Generate and review a Drizzle migration.
- Replace starter repository behavior with a DB-backed repository.
- Add repository integration tests.
- Fill the transaction matrix with every product-visible lifecycle transition.
- Decide which lifecycle transitions remain fail-loud/non-atomic.
- Add `service/transactions/` only for all-or-nothing product state
  transitions.
- Add rollback tests for required audit failures on transactional transitions.
- Add boundary tests proving external/provider work stays outside transactions.
- Update journeys to verify the durable side effect.
- Add package-local `src/testing/scenarios/` only after the domain has a real
  reusable multi-record lifecycle graph. Do not generate or commit empty
  scenario folders.
```

If a later generator version creates DB files, it must also generate cleanup,
testing builders, repository integration tests, and migrations, or it should not
create the DB files at all.

## Evidence Implementation Notes

The evidence package was the first new durable primitive built after the
product-domain generator contract existed. It is a useful DX reference because
it went through the full path:

```txt
package shell
  -> package docs
  -> DB schema and migration
  -> package service/repository/audit/tests
  -> API adapter
  -> OpenAPI client
  -> journey steps and e2e flow
```

The generator helped most at the package-shell stage. It produced a compiling
workspace with exports, scripts, Vitest config, README, local `AGENTS.md`, and
testing folders. The implementation then exposed the parts that still require
repo-local knowledge:

- generated package tests must be registered with Knip for both unit and
  integration patterns;
- generated product capabilities should be visible in
  `packages/<domain>/src/actions.ts` and root `pnpm actions:check` from the
  first slice;
- durable DB work needs a checklist for schema exports, relations, cleanup
  ordering, Drizzle migration review, and `updated_at` trigger placement;
- generated service tests should nudge developers to share one memory
  repository instance per test instead of returning a fresh repository from
  each `getRepository` call;
- API visibility still requires manual app wiring, route schemas, route-error
  mapping, central API error-code updates, and OpenAPI generation;
- journey visibility starts with generated operation adapters backed by the
  shared journey API runtime, then graduates to explicit `JourneyApiClient`
  methods, richer step decoders, flow composition, and e2e assertions once the
  API route stabilizes;
- final journey hardening should exercise more than the happy path: conflict
  responses, read models, and audit side-effect counts are part of the package
  contract when the service owns those semantics;
- generated durable packages should point developers toward package-local
  `src/audit/` only when the package owns required audit events.

Future product-domain generator improvements should encode those rails without
inventing product business logic. The right target is not a generator that
finishes a domain. The right target is a generator that makes the next required
file, check, and ownership boundary obvious.

## Relationship To Package Kinds

The product-domain generator is intentionally broader than `pnpm gen package`.
It creates an app-owned domain slice: owning package, API adapter, journey
rails, audit vocabulary, and product docs.

Use `pnpm gen package --args name=<name>,kind=<kind>` for smaller packages:

- `kind=incubator` when reserving a package boundary before the first lifecycle
  is known;
- `kind=provider-shell` for plain provider plumbing without a service;
- `kind=durable-primitive` for reusable typed behavior with split
  service/repository seams.

Use `pnpm gen product-domain` only when the feature needs a package, API
adapter, e2e journey, and product-local docs from the first slice.

## Files It May Modify

The generator may safely modify these files:

- `packages/api/src/app.ts` to mount the API module;
- `packages/api/src/index.ts` to export the API module;
- `packages/api/src/errors.ts` when new API wire error codes are needed;
- `packages/journeys/src/steps/index.ts` to export product journey steps;
- `actions.manifest.ts` to aggregate the generated package action manifest;
- `scripts/actions/coverage-catalog.ts` to register the generated starter
  journey id;
- `knip.json` to register generated package tests as entrypoints;
- root or workspace manifests when needed for scripts or dependencies.

The generator should avoid modifying these files until a later deliberate DB
slice:

- `packages/db/src/schema/index.ts`;
- `packages/db/src/schema/relations.ts`;
- `packages/db/migrations/*`;
- app runtime shells beyond the existing API module mount path.

## Generated Docs

Each product domain should get product-local docs:

```txt
docs/products/<domain>/blueprint.md
docs/products/<domain>/scenarios.md
docs/products/<domain>/database.md
docs/products/<domain>/durability.md
docs/products/<domain>/flows.md
```

`blueprint.md` should define the domain boundary, owned lifecycle, package/API
responsibilities, and what is intentionally out of scope.

`scenarios.md` should define the first e2e journey and any future journeys the
domain expects.

`database.md` should hold domain data-model notes until real schema work lands.

`durability.md` should hold the mechanical upgrade checklist for schema,
cleanup, DB testing builders/factories, DB-backed repository work, repository
integration tests, package-local scenario decisions, transaction matrix
decisions, and journey side-effect verification.

`flows.md` should contain Mermaid diagrams only when they clarify real package,
API, audit, queue, workflow, provider, or state-transition boundaries.

## Validation

After adding or changing this generator, run:

```sh
pnpm gen product-domain --args name=sample-domain
pnpm gen package --args name=sample-durable,kind=durable-primitive
pnpm gen package --args name=sample-provider,kind=provider-shell
pnpm gen tool --args packageName=sample-domain,toolId=sample-domain.record.create
pnpm install
pnpm format
pnpm generators:check:update
pnpm generators:check
pnpm workspace:check
pnpm architecture:check
pnpm openapi:generate
pnpm openapi:check
pnpm actions:check
pnpm knip
pnpm --filter @repo/sample-domain typecheck
pnpm --filter @repo/sample-domain test:unit
pnpm --filter @repo/sample-domain test:int
pnpm --filter @repo/sample-durable typecheck
pnpm --filter @repo/sample-durable test:unit
pnpm --filter @repo/sample-provider typecheck
pnpm --filter @repo/sample-provider test:unit
pnpm --filter @repo/api typecheck
pnpm --filter @repo/api test:unit
pnpm --filter @repo/journeys typecheck
pnpm --filter @repo/journeys test:e2e
pnpm verify
```

Then remove the generated `sample-domain` files before committing the generator
change unless the sample is intentionally being added as a real product domain.
Also remove any generated sample tool files before committing unless they are
part of the intentional snapshot fixture.

## Success Criteria

A generated product domain is successful when it:

- compiles immediately;
- has package-local unit tests;
- is already registered for package-local integration tests once durable DB
  behavior lands;
- has a mounted API adapter;
- has a journey stub that proves the running API path;
- emits one fail-loud audit event from the package service;
- declares action permissions and documents where service-layer access checks
  must be added before sensitive reads or mutations;
- documents the database and durability work that remains;
- keeps generated code boring enough for an agent to replace safely;
- follows the same package/API split as the workspaces standard.

The generator should bias toward explicit TODO rails over fake completeness.
The point is to prevent structure drift, not to ship a pretend product.
