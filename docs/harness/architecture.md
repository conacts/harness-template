# Architecture

This repository uses a framework-edge, typed-core architecture. Frameworks own
process wiring and transport. Packages own domain behavior, typed errors, tests,
and reusable contracts.

## Layers

Apps are thin runtime shells. They validate their environment, start framework
processes, mount package behavior, and translate framework events into package
calls. Avoid putting domain logic in `apps/*`.

Routes are transport adapters. Hono routes should parse input, attach auth
context, call package services, and serialize responses. Keep request/response
shape decisions in the route layer and reusable API wire helpers in
`packages/api`. Route middleware may enforce coarse transport permissions, such
as requiring an API key with `organization:write`, but it should not be the only
authorization gate for product capabilities.

Services are use-case boundaries. Services coordinate authorization, repository
calls, transactions, and domain rules. Expected failures should be typed and
returned through the package's chosen internal model.

Product access checks belong in services before sensitive reads, mutations, and
side effects. Use `packages/auth` to normalize the caller, `packages/actions` to
name the product capability and required permissions, and `packages/access` to
evaluate the actor against organization, workspace, resource, and action
metadata. API routes, tools, agents, workflows, CLI commands, SDK methods, cron
jobs, and tests should all reach the same service-layer decision instead of
duplicating policy at their entrypoints.

Do not use audit vocabulary as authorization input. `AuditActor` is for
lifecycle history and intentionally omits authorization facts such as API key
scope, membership grants, delegated agent permissions, and trusted workflow or
system actor metadata.

Audit is lifecycle history, not transport glue. Product-visible services should
inject `AuditService` from `packages/audit` through their dependency layer when
they emit audit events. Do not import audit as a singleton, and do not make
required audit writes best-effort.

Repositories are persistence adapters. They should know Drizzle and database
shape, but they should not own transport policy or framework response codes.
`null` is acceptable at the repository boundary for "not found"; services should
translate that into package errors when the caller needs a typed failure.
Repositories should accept a structural query executor when the same repository
must run against the root database client and a Drizzle transaction executor.
They should not open transactions themselves.

Environment contracts live with their owner. Use T3 Env in the app or package
that consumes the variables. Raw `process.env` reads should stay inside the
owner's `env.ts` unless wiring the strict runtime object for that contract.

## Public Entrypoint Roles

Architecture-sensitive packages classify every key in their package export map
under `publicEntrypoints` in `repository.classification.json`:

- `runtimeFree` is for provider-neutral core, policy, schema, fake, memory, and
  testing surfaces that can be cold-imported without runtime configuration;
- `runtimeAdapters` is for env modules, provider SDK adapters, default
  repositories or services, and process-owned composition; and
- `framework` is for framework-owned configuration, providers, components, or
  request/runtime entrypoints.

The role describes the whole transitive import graph, not the apparent purpose
of the leaf export. A runtime-free export may accept an injected repository or
provider interface, but it must not eagerly reach an env module, optional
provider SDK, classified runtime adapter, default singleton, API server
(including internal `server.ts` or `server/*` modules), or unrelated framework
graph. Apps own default composition and import explicit adapter/framework
entrypoints when they need those dependencies.
Source and production targets cannot be shared between `runtimeFree` and an
adapter or framework role; the checker rejects that incompatible classification
instead of subtracting the shared target from its deny graph.

`pnpm architecture:check` derives source and production-default targets by
following recursively active Node export conditions in declaration order, then
cold-imports each declared runtime-free public specifier so Node resolves the
default branch and every reachable nested set of declared user conditions, such
as `browser` plus `development` or `react-server`. When CommonJS `require`
selects a distinct public target, the checker also cold-requires its source and
production branches under the same environment and user-condition matrix. An
export or import map that declares `node-addons` is also probed with Node's
`--no-addons` mode so its fallback branch remains covered. Likewise, mappings
that declare `module-sync` are probed with `--no-require-module` so disabling
synchronous ESM loading cannot reveal an unchecked fallback.
Export-map targets are combined with conditions declared by package `imports`
maps, including combinations contributed by separate import-map aliases, so
the same consumer condition set reaches every active boundary. The checker also
walks repository-owned packages reachable from each runtime-free target and
adds the export/import conditions accumulated along those dependency paths to
the cold-import matrix. Export-map targets are canonicalized with file-URL
semantics before existence and graph checks. It runs source imports with
provider variables
absent, with repository env keys set to malformed sentinel values, and with
`NODE_ENV=development` and `NODE_ENV=test` while provider variables remain
absent. Env-key discovery covers `env.ts` and `env/index.ts` owners, direct
`process.env` reads, injected `runtimeEnv` reads, and `runtimeEnvStrict`
contract keys.
External provider package specifiers declared by any participating workspace
form one repository-wide deny set. Repository-owned cross-owner edges remain
scoped to their declaring workspace, and tracked exceptions remain scoped to
their named runtime-free entrypoint.
Resolved files are also checked against both installed dependency paths and
realpathed repository package roots, so a package `imports` alias cannot hide a
denied external or workspace provider behind an internal specifier.
Every source, production, and condition-specific target declared by a
classified adapter or framework export, plus its transitive repository module
graph, enters the repository-wide deny set. Wildcard expansion collects
concrete files from every reachable conditional target, even when a file exists
only under a non-default condition, and canonicalizes target query and fragment
suffixes before filesystem matching. Declaration-only `types` targets are
excluded because they do not create executable edges. Wildcard role keys are
expanded to the concrete package files they export before adapter graphs are
walked or runtime-free public specifiers are probed; a wildcard role with no
concrete executable target fails classification instead of silently running
zero checks. A runtime-free export therefore
cannot bypass the boundary by importing an internal child of a classified
entrypoint directly, by reaching that child through the owning package's
`imports` aliases, or by selecting a non-default Node export branch.
Static binding imports, re-exports, side-effect imports, dynamic imports, and
static calls through aliases created from named, namespace, default, or static
CommonJS `node:module` bindings of `createRequire`, plus unshadowed CommonJS
`module.require` or statically named `module["require"]` calls and inline calls
through dot or computed `createRequire` results, remain part of that graph. The
checker parses decoded module specifiers with URL query and fragment semantics,
including import trivia, dynamic import options, and export-map roots, while
ignoring commented examples, shadowed loader and `createRequire` factory names, and erased
clause-level or specifier-level type-only imports or re-exports. Real
`createRequire` aliases remain recognized
when declared in loop initializers, while hoisted `var` declarations anywhere
in an enclosing function or module and lexical declarations in switch cases
retain JavaScript's scope semantics. Literal
absolute paths and `file:` URLs join
classified graphs only when their resolved files remain inside the repository.
When a package mapping uses an array fallback, invalid package targets are
skipped before the checker selects the same source or production target Node
would load, including nested package `imports` aliases and workspace `exports`
traversed inside classified graphs. Explicit `null` and recursively null-only
export-map entries remain private exclusions: they need no public role and
suppress matching wildcard files from concrete probes.
Runtime-free targets contained in that transitive graph remain denied; their
runtime-free classification does not subtract them from the adapter or
framework graph.
Classified adapter and framework public specifiers are also denied before Node
resolution, so a caught import of an unavailable adapter cannot hide the
declared dependency edge. A tracked exception naming that public specifier
remains valid after Node resolves it to a file. Filename-based env, server, and
default-composition checks apply only to files owned by the importing package,
not similarly named files in installed dependencies.
Production probes retain the absent and malformed provider-variable cases while
setting `NODE_ENV=production` so production-only dependency edges are exercised.
Production targets are rebuilt through the owning Turbo package closure before
every probe, allowing Turbo to reuse valid cache entries without trusting stale
local `dist` output. The build includes every participating adapter and
framework owner even when it declares no runtime-free entrypoint. A failed
build reports only secret-free process status metadata rather than captured
stdout or stderr.
Each cold-import child has a ten-second timeout. A child that exceeds that
limit is terminated with an uncatchable signal, and a child that times out or
terminates by signal produces the same secret-free, machine-readable entrypoint
diagnostic instead of hanging the architecture gate.
After the awaited public import returns, the child also writes an out-of-band
completion marker. A status-zero exit without that marker produces a
machine-readable incomplete-import diagnostic instead of being accepted as a
successful probe.
Each failure is a JSON diagnostic with the package, public entrypoint, source or
production mode, selected module and user conditions, env probe, and exact dependency edge;
environment values are never included.

Temporary exceptions belong beside the entrypoint declaration and must name an
exact normalized dependency edge, a `HAR-*` issue, and a reason. The success
report lists every tracked exception so it cannot become invisible baseline
behavior. The reserved `runtime-graph` dependency temporarily exempts only the
transitive classified graph rooted in adapter or framework entrypoints from the
same declaring workspace as the named runtime-free entrypoint. It does not
exempt an unrelated workspace's graph, including a module shared by both the
declaring workspace and another workspace graph. Use it only when a linked
issue owns splitting an already-shared module graph. The separate reserved
`runtime-graph-overlap` dependency may accompany `runtime-graph` only when that
linked issue explicitly tracks the cross-workspace overlap; it keeps that known
overlap visible without turning every transitive file into a separate
exception. Provider, local runtime-boundary, and exact classified-target checks
remain active. Remove the exceptions when the linked owner gap closes.

Testing helpers live beside the package they support. Builders, factories, and
scenario helpers belong in `src/testing/` and should be exported through a
package `./testing` export when another workspace needs them.

Capability folders are opt-in and should make package behavior obvious:

- use `src/audit/` when a package emits audit events. Keep package-specific
  action names, record helpers, and audit failure wrapping there;
- use `src/queues/` when a package publishes or handles queue events. Keep
  package-specific payload schemas, publishers, and handlers there;
- do not create empty capability folders. Add them in the same change that adds
  real behavior.

Shared UI styles follow the same owner-first boundary. `packages/ui` owns theme
tokens and source discovery for its own components; it must not reach into
repository apps. Every consuming app owns a local global stylesheet that imports
the public package stylesheet and registers only that app's source root:

```css
@import "@repo/ui/globals.css";
@source "../**/*.{ts,tsx}";
```

Tailwind resolves `@source` paths relative to the stylesheet that declares
them, so keep the consumer file at a stable app-local path and adjust the glob
when using another layout. Consumers may set `--font-sans-override` to a
framework-managed font variable. Without that override, `@repo/ui` uses an
explicit system sans-serif stack.

## Transaction Boundaries

`packages/db` owns the shared transaction primitive. Use
`runDatabaseTransactionEffect` for the default root database executor and
`runDatabaseTransactionWithEffect` when tests or runtime wiring pass an explicit
transaction-capable executor.

The transaction helper is intentionally boring. It starts a Drizzle
transaction, passes the transaction executor into the callback, commits on
success, rolls back on failure, and maps database wrapper failures into
`DatabaseTransactionError`. It does not know about audit, queues, providers,
outbox rows, or package lifecycles.

Domain services decide when to use a transaction. Use one short transaction
when the authoritative product write and required audit write describe one
inseparable lifecycle transition. Do not hold a transaction open while calling
model providers, storage providers, payment providers, email providers, queues,
webhooks, workflow starters, or any other remote system.

Transactional functions belong to the package that owns the single product
state transition being made authoritative. Keep boring persistence queries in
repository modules. Keep transaction runners in `service/transactions/` next to
the service logic that decides when a transaction is required. Audit, outbox,
and ledger writes follow the owning transition and do not decide ownership.
Use `docs/harness/transactional-lifecycle-process.md` before applying this
structure to another package.

`pnpm lint` blocks raw imports of the shared database transaction runner outside
`packages/db/src/transaction`, package `service/transactions/`, and tests.
`pnpm architecture:check` flags package audit writes that do not use
`runLifecycleTransactionEffect`. Use
`architecture-allow required-audit-outside-transaction` only for a deliberately
documented fail-loud/non-atomic lifecycle where rollback is not required.

The reference implementation is evidence support-status updates:

```text
evidence service
  -> run database transaction
  -> create evidence repository from tx
  -> create audit repository from tx
  -> update evidence claim support status
  -> record evidence.claim.support_status.updated
  -> commit or roll back together
```

Future packages should copy that shape only for lifecycle transitions that need
all-or-nothing semantics. Simpler lifecycle writes may stay fail-loud and
non-atomic when the local package docs state the tradeoff and tests prove the
audit failure is visible.

## Error Model

Keep domain and package-specific errors co-located with their owner:

- API wire errors live in `packages/api`.
- API adapter errors live in `packages/api/src/modules/*/errors.ts` when the
  error exists only to translate framework or wire behavior.
- Package errors live in that package's `src/errors.ts`.
- Do not create a shared error package until duplication proves a small shared
  primitive is needed.

Effect is the preferred model for expected failures inside typed internals when
the code involves IO, dependencies, resource ownership, concurrency, retries,
scheduling, or deterministic tests. Do not introduce a separate Result library
for new internals unless a public API intentionally needs that plain-value
contract and the reason is documented.

Unsuffixed functions should use the package's typed error model when a caller
can reasonably handle failure. In Effect-backed packages, unsuffixed internal
operations should return Effects. Plain Promise or throwing wrappers are
adapters and must make that boundary explicit. Throwing compatibility helpers
must use the `...OrThrow` suffix.

Throw only at framework seams, compatibility wrappers, or hard programmer
invariants. Prefer returning typed errors everywhere else.

## Generator Contract

`docs/harness/generator-contract.md` is the canonical generator contract. This
section summarizes the architecture-level rule: generators declare role,
status, valid starter folders, intentionally absent folders, and the next
scaling move. They should not merely copy files.

Use `pnpm gen product-domain` for a new product slice that needs an owning
package, API adapter, audit vocabulary, product docs, and journey/e2e proof.
Use `pnpm gen product-domain --args name=<domain-name>` for non-interactive
agent work. The product-domain generator composes the repo standards into one
starter shape:

```txt
packages/<domain>
packages/api/src/modules/<domain>
packages/journeys/src/steps/<domain>.ts
packages/journeys/src/journeys/<domain>.e2e.test.ts
docs/products/<domain>
```

Generated product domains intentionally start with an in-memory repository and a
database checklist instead of generated Drizzle schema or migrations. Replace
the starter repository with a DB-backed repository only after the product's
schema, cleanup helpers, builders, migration, and integration tests are
designed. See `docs/harness/product-domain-generator.md` for the full contract.

Use `pnpm gen package` for interactive package creation or
`pnpm gen package --args name=<package-name>,kind=<kind>` for non-interactive
agent work. `kind` defaults to `durable-primitive` for backward compatibility.
Allowed package kinds are:

- `incubator`: reserves a package boundary while the first lifecycle is still
  being designed;
- `provider-shell`: creates a plain provider package for env contracts,
  constants, templates, or SDK client factories before real operations exist;
- `durable-primitive`: creates typed errors, split service/repository seams,
  starter memory persistence, tests, scalable testing folders, package README,
  and local package `AGENTS.md`.

The generator writes package status and decision checklists into the generated
README and `AGENTS.md` so placeholder packages do not look accidentally
complete. It also registers generated unit and integration test patterns as
Knip entrypoints so the starter package can pass root hygiene checks as it grows
into durable behavior. Run `pnpm install` after adding a workspace so pnpm
refreshes workspace links and the lockfile importer.

Generated output should follow the same scaling ladder used by testing and
examples:

```text
builder -> factory -> scenario -> example -> future seed/materializer
```

Durable packages may start with builders and factories. Package-local scenarios,
examples, and future seed/materializer behavior are separate scaling moves and
should not be generated as empty placeholders.

`pnpm gen scenario` and `pnpm gen example` are reserved as future docs-only
generator contracts. The first would create package-local lifecycle graph rails;
the second would create complete example graph rails inside `packages/examples`.
Neither should seed databases or create operator commands. Seed/materializer
behavior remains future adapter work that consumes resolved examples.

Generated product domains include access rails, not a finished policy
implementation. The starter action manifest declares permission metadata, the
API adapter uses coarse API key middleware, and the package README/AGENTS/docs
ask where the real service-layer `@repo/access` check belongs. Add access
readers, actor mapping, and deny-path tests only when the domain has a concrete
sensitive read or mutation to protect.

Domain-specific code can replace the starter service, but keep the same package
shape unless there is a documented reason to diverge. Generated packages
intentionally do not include `src/audit/` or `src/queues/`; add those folders
only when the package owns real audit or queue behavior.
Generated durable packages include a blank transaction matrix and checklist in
their README. Fill that matrix before adding `src/service/transactions/`, and
keep non-atomic lifecycle decisions documented there.

Provider shell packages are intentionally plain. If a new package only owns env
validation, constants, templates, SDK client factories, or direct SDK
re-exports, use `kind=provider-shell` and do not add an Effect service until the
package owns real provider behavior. See `docs/harness/provider-services.md`
for the provider operation trigger rule.

Test-only infrastructure packages are another exception. `packages/journeys`
was generated with the package generator, then trimmed into an e2e workspace:
runtime helpers live directly under `src/`, reusable flow steps live under
`src/steps/`, and full journeys live under `src/journeys/*.e2e.test.ts`. Do not
add package services, audit folders, or queue folders to test-only workspaces
unless they become real product primitives.

Use `pnpm gen workflow-module` for interactive workflow module creation or
`pnpm gen workflow-module --args name=<workflow-name>` for non-interactive
agent work. The workflow module generator creates the module-local schema,
workflow, starter service, and unit tests, then wires the module into the
`packages/workflows` starter composition. Generated workflow modules should use
Effect for step internals, typed workflow validation/start failures, and
`@effect/vitest` tests. See `docs/harness/workflows.md` for the workflow
dependency standard. Generated workflows are starter contracts, not finished
product behavior; replace the stub steps with domain-specific work before
calling them from API routes or cron handlers. Do not add module-local workflow
services or layers until a step owns real IO.

Use `pnpm gen api-module` for interactive API domain creation or
`pnpm gen api-module --args name=<plural-module-name>` for non-interactive
agent work. Pass `singular=<singular-resource-name>` when the singular cannot
be derived cleanly from the plural module name. The API module generator creates
the API adapter shape, a local module `AGENTS.md`, wires the route into
`createApiApp`, exports the module from `packages/api`, and inserts the
module's API error codes into the shared wire-error union. For durable domains,
prefer pairing that adapter with an owning package like `packages/workspaces`
instead of leaving repositories and services inside `packages/api`.

Use `pnpm gen tool` for interactive product-tool creation or
`pnpm gen tool --args packageName=<package-name>,toolId=<domain.tool-name>` for
non-interactive agent work. Pass `fileName=<file-name>` when the file name
should not be derived from the final tool-id segment. The tool generator creates
`packages/<owner>/src/tools/<file>.ts`, a unit test proving the descriptor,
direct Effect execution, and AI SDK adapter, ensures the owning package depends
on `@repo/tools`, and exports the tool through `src/tools/index.ts` and package
root `src/index.ts`. It also registers the owning package's generated tool test
as a Knip entrypoint. It intentionally does not add audit, queue, registry
composition, or tool-set scaffolding.

Generators should teach the current standard. If the hand-written reference
module moves to Effect-backed internals, generator output must move with it
before the old style spreads into new packages.

## Repository Invariant Report

Run `pnpm invariants:report` after adding or removing a workspace, changing a
distribution role, changing registry candidacy, or moving a declared package
surface. `repository.classification.json` declares non-derivable intent; the
report derives dependencies and action, access, audit, transaction, repository,
service, API, CLI, journey, queue, workflow, tool, and env evidence from source.

A `missing` surface is different from a `valid-absence`. HAR-52 promotes only
explicit classification contradictions and mechanically derived surface drift
to hard failures; dependency-direction judgments remain advisory. See
[`repository-invariants.md`](./repository-invariants.md) for the report,
enforcement policy, and strict completion gate.

## Architecture Contract Checks

Run `pnpm architecture:check` after changing package boundaries, generator
templates, transaction layout, audit writes, or capability folders. The check
enforces mechanical architecture rules that should not rely on taste during
review:

- package `src/audit/` and `src/queues/` folders must contain real behavior
  files, not only placeholder indexes;
- package action manifests and lifecycle transaction module shape must satisfy
  the narrow rules in `konsistent.json`;
- packages must not import app runtime code from `apps/*`;
- transaction runner files must not live under `repository/transactions`;
- required audit writes must use a lifecycle transaction runner or document a
  deliberate fail-loud/non-atomic exception;
- every app/package workspace must have exactly one live classification;
- required and intentionally absent surfaces, including transaction rails,
  must match source;
- packages with lifecycle transaction runners must retain their README
  transaction matrix;
- registry item names must agree with registry eligibility;
- runtime workspace dependencies must resolve to classified workspaces.
- every export in a participating architecture-sensitive package must have one
  public-entrypoint role, and runtime-free exports must pass the source,
  production, and environment cold-import matrix.

The final phase of `pnpm architecture:check` runs the machine-readable
`pnpm konsistent:audit` command. Konsistent owns only static file, import,
export, declaration, and barrel conventions for cohorts that source paths can
identify without a second catalog. Repository-specific semantic and runtime
checks stay in their existing owners. Read
[`structural-conventions.md`](./structural-conventions.md) before adding or
changing a rule.

The invariant portion can be run alone with `pnpm invariants:check`. It prints
advisory dependency-direction findings separately and does not fail for them.
Use `pnpm invariants:check:strict` at phase/release handoff when every advisory
must be resolved or deliberately deferred before proceeding.

`pnpm lint` owns AST-level guardrails that Oxlint can express directly:

- raw `process.env` reads must live in owner `env.ts` files or documented
  infrastructure exceptions;
- shared database transaction runner imports are limited to package transaction
  runners, `packages/db/src/transaction`, and tests; and
- resolvable runtime import cycles are rejected across the repository while
  type-only imports remain exempt.

Large file shape, module depth, dependency-role appropriateness, and whether a
service/repository should split remain architecture-review concerns instead of
hard linter rules until existing packages fully converge.

`pnpm lint` includes a non-failing line-count advisory for non-test files above
800 lines. Treat the warning as a prompt to consider a subdirectory with
smaller cohesive modules, not as a hard rule. Generated artifacts, migrations,
snapshots, local build output, archived thread docs, and tests are excluded from
the default advisory; run `pnpm file-lines:check:tests` when test size is the
specific question.

`pnpm lint` is the fast standard-rule loop. `pnpm lint:type-aware` runs Oxlint
with the separately installed `oxlint-tsgolint` backend, builds the TypeScript
project graphs, and runs both the standard rules and type-aware rules such as
floating-promise and unsafe-stringification checks. Keeping the commands
separate gives developers a fast inner loop even though type-aware mode is a
rule superset.

`pnpm lint:all` runs both warning ratchets and is part of `ci:pr`, `verify`, and
exact-head signoff. The standard and type-aware passes both permit zero
warnings. Floating promises, unsafe stringification, redundant unions, missing
sort comparators, unsafe template expressions, and unbound methods are errors
across production and test code. Unsafe member access, assignment, calls,
arguments, returns, and narrowing assertions are also global errors. This
applies to root operator scripts as well as applications, packages, generators,
and tests; `packages/ui` remains the generated-source exception described
below. Conditions must state whether they test presence, non-empty text or
collections, numeric range, or an actual boolean; broad truthiness is not a
substitute for boundary decoding. Control-flow statements require braces, and
TypeScript suppression comments require a meaningful description while
`@ts-ignore` and `@ts-nocheck` remain forbidden. The type-aware pass also
rejects awaiting non-thenables, array deletion and `for-in` iteration, unsafe
unary negation, non-Error Promise rejections, and mismatched getter/setter
types. Promise-returning functions cannot be passed to callbacks that discard
their result, promise executors must settle through a single path, caught errors
must remain attached when rethrown with new context, and Promise rejection
callbacks receive `unknown`. Promise handlers must return consistently,
executors cannot accidentally return timer handles, and functions created in
loops cannot capture mutable loop state. Non-null assertions, casts, and
explicit generic defaults cannot be used when normal control-flow narrowing or
inference already provides the required type. Type assertions use one
consistent form, duplicate union or intersection constituents are rejected,
class members that are never reassigned must be readonly, and generic
parameters must relate multiple positions in a signature. The generated OpenAPI
JSON runtime validates successful response bodies against the checked-in
OpenAPI document before returning operation-specific types. Redundant
constructors and verbose null guards are rejected, while returned promises
follow the configured `return-await` policy.
`typescript/prefer-nullish-coalescing` applies only to missing-value fallback;
behavior that deliberately treats blank strings, zero, or independent boolean
predicates as absent must express that policy explicitly.
`typescript/no-confusing-void-expression` requires void-returning callbacks to
use block bodies so they cannot look like value-returning expressions.
`typescript/no-unnecessary-condition` rejects dead conditions, but it must not
erase runtime validation: external data, dynamically imported configuration,
provider responses, JavaScript callers, and state that can change across an
`await` stay `unknown` or use an honestly widened boundary type until decoding
or narrowing proves the condition. The current baseline needs no exception for
these three rules.

Treat values from JSON, environment/process state, dynamically imported
modules, provider SDKs, HTTP responses, filesystem state, and JavaScript callers
as `unknown` until the owning boundary proves their shape. Prefer a Zod or
Effect Schema decoder when a durable wire or configuration contract exists; use
a focused type guard for small structural boundaries and a narrower local
interface for SDK capabilities. Preserve typed Effect failure channels when
decoding can fail. Do not replace unsafe values with `any`, narrowing casts,
non-null assertions, suppression directives, or helpers that merely hide an
unchecked operation. Tests must build valid typed fixtures or exercise the same
runtime decoder used by production code instead of casting malformed objects
into domain types.

Imports and exports must identify type-only
edges, and duplicate declarations from the same module are rejected. Type-only
imports cannot leave a runtime side-effect import behind, local bindings cannot
shadow an outer declaration, and redundant boolean-literal comparisons are
simplified. Throwing boundaries must emit `Error` objects, including adapters
that unwrap typed Effect failures or foreign defects. Dynamic `import(...)` type
annotations remain available for module shapes that are loaded dynamically at
runtime. Type-aware lint also rejects unsafe enum comparisons, invalid spreads,
and ambiguous `+` operands. Deprecated APIs are rejected so library migrations
cannot silently accumulate. Switches over repository-owned unions must enumerate
every member; adapters for open external unions should narrow the supported
subset before switching so newly added provider variants remain explicitly
unhandled. The sole deprecated-API exception is the
`@ai-sdk/workflow` 1.0 approval bridge in
`packages/agents/src/sdk/ai-sdk/workflow-tool-approval-compat.ts`; remove the
file-specific override when WorkflowAgent exposes generation-level
`toolApproval`. Start additional type-aware rules with a
documented warning baseline only when the backlog cannot be cleaned up in the
same change, ratchet it downward as findings are fixed, and promote the rule to
an error when its backlog reaches zero.

`packages/ui` is regenerated from shadcn/ui and AI Elements sources. Oxlint
excludes that package rather than asking agents to hand-edit generated
components solely to satisfy repository lint rules. Type checking and builds
still validate its integration with the workspace.

Type-aware linting does not pass `--type-check`; the existing TypeScript 5.9
compiler commands remain authoritative until a deliberate TypeScript 7
migration. Type-aware discovery uses each file's nearest `tsconfig.json`, so
those configs must avoid TypeScript 7-removed compatibility options such as
`baseUrl`.

## Architecture Review Habit

Use the `improve-codebase-architecture` skill at merge seams, not after every
commit. Good triggers are:

- a generated package has become a durable primitive;
- a change adds package + API + journey behavior in one slice;
- `service.ts`, `repository.ts`, or route modules have become hard to scan;
- a package is about to become the reference shape for future generated code.

Architecture review should produce candidates for improving locality and module
depth. Mechanical violations belong in `pnpm architecture:check`; subjective
shape improvements belong in review and follow-up refactors.

## Workspace Command Contract

Run `pnpm workspace:check` after changing package scripts, dependency versions,
the workspace or lockfile, Turbo tasks, or generators. The check keeps the
command and dependency surfaces deterministic without forcing fake scripts into
thin workspaces:

- every app and package must expose `clean`, `format`, and `format:check`;
- workspaces with `tsconfig.json` must expose `typecheck`;
- workspaces with `tsconfig.build.json` must expose `build`;
- workspaces with Vitest configs or test files must expose the standard test
  scripts;
- `turbo.json` must define every shared workspace task the repo expects Turbo
  to orchestrate;
- Sherif must accept workspace manifests, including dependency version
  consistency and deterministic dependency ordering; and
- `pnpm dedupe --check` must confirm that the committed lockfile cannot be
  simplified further.

The root TypeScript version-specifier difference is an intentional,
specifier-scoped Sherif exception while TypeScript remains pinned at `5.9.3`.
The workspace contract independently requires the root manifest to use exactly
`5.9.3` and every workspace TypeScript declaration to use `^5.9.3`, so the
Sherif exception cannot hide later workspace drift. The docs-only
`packages/observability` directory is explicitly excluded from
`pnpm-workspace.yaml`; new unmatched package directories remain visible to
Sherif.

Run `pnpm generators:check` after changing generator internals, registrations,
or templates. The generator snapshot is a dry-run contract for prompt/action
shape. Update it with `pnpm generators:check:update` only when the generated
rails intentionally change.

Thin config/tooling workspaces may stay intentionally smaller when their files
do not trigger those requirements.

## Directory-Local Agent Rules

Use nested `AGENTS.md` files for directories where a wrong change can easily
violate the template's architecture. Keep them short and focused on local
boundaries: what belongs there, what must stay elsewhere, and which commands
prove the change.

Current high-risk areas with local rules:

- `apps/api` for the thin API runtime shell.
- `apps/cli` for API-first operator commands.
- `packages/api` for Hono app construction, middleware, route adapters, and
  OpenAPI contracts.
- `packages/audit` for append-only lifecycle history.
- `packages/auth` for Better Auth, API keys, and auth policy.
- `packages/db` for schema, migrations, and DB testing helpers.
- `packages/documents` for durable artifact records and parser boundaries.
- `packages/evidence` for durable claims, citations, support status, and source
  links.
- `packages/harness` for worktree runtime behavior.
- `packages/journeys` for cross-package e2e journey fixtures and flows.
- `packages/workspaces` for organization-scoped workspace domain behavior.
- `packages/queues` for Vercel Queues provider helpers.
- `packages/workflows` for Vercel Workflow modules.

When a new package becomes a durable boundary, add a local `AGENTS.md` in the
same change that establishes the boundary.
