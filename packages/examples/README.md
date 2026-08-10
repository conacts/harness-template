# @repo/examples

Reusable example contracts for the harness template.

This package owns local/development example composition and typed resolved
example output. The root export is an importable example source, not a command
surface. `@repo/examples/resolved` is the provider-free open graph kernel, while
the explicit `@repo/examples/local` subpath is the guarded adapter for
operator-owned materialization, receipt projection, and cleanup.

## Package Status

`incubating`

The package owns the first in-memory artifact-workflow scenario. Database-backed
composition and cleanup are covered by focused integration tests. The CLI
consumes the `./local` adapter; package-owned commands remain intentionally out
of scope.

## Scope

This package should own:

- the closed implemented example catalog and its exact example-name vocabulary;
- the open resolved-example graph vocabulary and deterministic constructor;
- an implemented scenario catalog with a default scenario selection;
- resolved-example helper functions that keep output deterministic;
- package-specific typed errors;
- local/development example composition;
- a guarded `./local` adapter that projects receipts and materializes or cleans
  only validated local state.

This package should not own:

- product services or product state transitions;
- database schema, repositories, or migrations;
- harness or CLI command implementations;
- general-purpose database seed or administration behavior;
- journey/e2e assertions;
- package-local testing helpers that belong in the package owning the records;
- receipt file persistence.

Use this mental model:

```text
builder -> factory -> scenario -> example -> local materializer adapter -> operator command
```

The repo-wide generator contract in `docs/harness/generator-contract.md`
defines how generated packages and product domains point toward this ladder
without creating empty scenario, example, or seed/materializer placeholders.

Package-local builders, factories, and scenarios live in the owning package:

- **builders** are fluent, pure setup helpers for readable intent;
- **factories** create valid records or service inputs in one call;
- **scenarios** create reusable package-local relationship graphs or
  lifecycles;
- **examples** compose package scenarios into complete local/development
  application graphs;
- **local materializer adapters** consume resolved examples behind an explicit
  local/development safety target;
- **operator commands** select the environment, print receipts, and choose when
  to materialize or clean up.

`@repo/examples` sits at the example step. It composes public package testing
surfaces and services into realistic local/development state descriptions.
`@repo/examples/local` is a separate runtime adapter seam; importing the root
package cannot write or delete durable state.

## Resolved Example Boundary

`ResolvedExample` is the handoff shape between an example and whatever consumes
it. It records the created resource graph plus metadata so callers do not have
to infer what was created. Cleanup hints live in `ResolvedExample.metadata`
because they are future seed/materializer guidance, not a durable operation
receipt or file lifecycle.

The resolved graph is versioned and normalized. Resource references include a
stable `resourceKey`, owning package, and lifecycle of `created` or
`referenced`. Cleanup hints point at the same resource keys. The helper sorts
and dedupes graph IDs, resources, and cleanup hints so journeys, previews, and
future seed/materializers can consume the shape deterministically.

Examples are complete by construction. If an example name is selectable, the
scenario must build a coherent graph with every required dependency present.
Do not add partially complete examples and ask consumers to fill in missing
records later.

The resolved graph vocabulary is open even though selection is closed.
Extension authors import `ResolvedExample`, `ExampleGraph`, related graph
types, and `createResolvedExample` from `@repo/examples/resolved`. The
constructor preserves a custom name literal, so a `"billing-pilot"` input
returns `ResolvedExample<"billing-pilot">`. That does not add the name to
`exampleNames`, make it an `ExampleName`, or let `createExampleEffect` select
it. The resolved subpath has no scenario, Effect, provider, local adapter, or
materializer dependency.

The package root continues to re-export the resolved vocabulary during the
pre-1.0 migration window. Existing root imports therefore remain compatible,
but new extension code should use `@repo/examples/resolved` so its dependency
closure stays limited to the provider-free kernel.

Examples may gain flavors or configuration later, such as a small artifact
workflow, a larger SEC-1-style workspace, or optional chat/agent trails. Those
options should tune a complete example, not create incomplete variants.

Root examples do not write files, persist receipts, seed databases directly,
expose CLI commands, or execute cleanup. They return importable, deterministic
data. The `./local` adapter composes approved package services and DB cleanup
helpers only after validating a branded local/development target. The CLI owns
environment parsing, receipt JSON, exit status, and command registration.

Scenario-local `testing/` helpers may materialize an example through real
package services for integration tests and local/development command consumers.
Those helpers remain internal proof fixtures. The public runtime facade is
`@repo/examples/local`, not `@repo/examples/testing`.
Write-capable local adapters require a validated local/development target before
durable state is written or deleted. Command surfaces such as `apps/cli` own
environment parsing and pass the validated target into the adapter; direct
imports cannot call the write path with only a raw DB client.

The first intended scenario is `artifact-workflow`:

```txt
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

## Current Slice

The package currently exports:

- `createExampleEffect`;
- `examplePackageStatus`;
- `exampleNames`;
- `exampleDefinitions`;
- `defaultExampleName`;
- `ExampleName`;
- `ExampleDefinition`;
- `ResolvedExample`;
- `ExampleGraph`;
- `ExampleResourceReference`;
- `ExampleCleanupHint`;
- `createExampleResourceKey`;
- `getExampleDefinition`;
- `createResolvedExample`;
- `createArtifactWorkflowExampleEffect`;
- typed example errors.

The `@repo/examples/resolved` subpath exports only:

- `ResolvedExample<Name extends string = string>` and its graph vocabulary;
- `createResolvedExample` with const-generic name inference;
- `createExampleResourceKey`; and
- `resolvedExampleContractVersion`.

The `@repo/examples/local` subpath exports:

- the branded artifact-workflow materializer target;
- materialization through approved package services;
- deterministic receipt projection from `ResolvedExample` resources and
  cleanup hints;
- receipt decoding and validation with bounded arrays, strings, and serialized
  size;
- ordered, scope-checked cleanup with deleted, skipped, and failed results.

The current projection contract accepts at most 128 resources, 128 cleanup
hints, 512 characters per string field, and 32 KiB of serialized projection
data. Cleanup sorts validated hints by `order` and then `resourceKey`; it does
not trust caller-supplied JSON array order.

`exampleNames` is intentionally not a wish list. It must include only
implemented scenarios that `createExampleEffect` can execute.

`createArtifactWorkflowExampleEffect` composes public package testing
surfaces for documents, evidence, exports, chat, agents, workspaces, and DB auth
records. It returns the created graph plus a `ResolvedExample` that tests,
journeys, or future local seed/materializers can consume directly.

The scenario is organized as:

```text
src/scenarios/artifact-workflow/
  index.ts
  definition.ts
  example.ts
  graph.ts
  testing/
    assertions.ts
    db-composition.int.test.ts
    materialize.ts
    readback.ts
src/local/
  index.ts
  projection.ts
  cleanup.ts
```

`definition.ts` owns catalog metadata, `example.ts` owns the public in-memory
example constructor, `graph.ts` owns deterministic resolved graph construction,
and `testing/` contains scenario-specific DB composition internals. `local/`
is the deliberate local/development runtime adapter consumed by the CLI.

The artifact-workflow materializer creates one package-local typed context after
identity setup. That context binds the actor, audit context, organization, run,
storage service, user, and workspace shared by the document/evidence, export,
and agent/chat steps. Package-specific authorization remains constructed in
each owning step, while auth-record callbacks and resolved-example cleanup stay
outside the context. The context is an internal locality tool; it is not part of
the public materializer or CLI adapter contract and must not be generalized
across unrelated examples.

`pnpm gen example` is reserved as a future docs-only generator placeholder for
this shape. It should generate complete example graph rails inside
`packages/examples` only after package-local scenarios are stable. It should not
seed databases, write files, expose CLI/harness commands, or execute cleanup.
The package-local precursor is future `pnpm gen scenario`, which would create
`packages/<owner>/src/testing/scenarios/` rails for reusable lifecycle graphs.

Do not add additional scenario folders as placeholders. Each scenario file must
own a real reusable graph.

## Verification

```sh
pnpm --filter @repo/examples test:unit
pnpm --filter @repo/examples test:consumer
pnpm --filter @repo/examples test:int
pnpm --filter @repo/examples typecheck
pnpm --filter @repo/examples build
pnpm --filter cli test:unit
```
