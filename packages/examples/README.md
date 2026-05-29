# @repo/examples

Reusable example contracts for the harness template.

This package owns local/development example composition and typed resolved
example output. It is an importable example source, not a command surface.

## Package Status

`incubating`

The package owns the first in-memory artifact-workflow scenario. Database-backed
composition is covered by a focused integration test and a testing-only
materializer surface consumed by the root `pnpm examples:materialize` command.
Package-owned materialization commands remain intentionally out of scope.

## Scope

This package should own:

- example names and resolved-example vocabulary;
- an implemented scenario catalog with a default scenario selection;
- resolved-example helper functions that keep output deterministic;
- package-specific typed errors;
- future local/development example composition.

This package should not own:

- product services or product state transitions;
- database schema, repositories, or migrations;
- harness or CLI command implementations;
- database seeding commands or seed execution;
- journey/e2e assertions;
- package-local testing helpers that belong in the package owning the records;
- cleanup execution.

Use this mental model:

```text
builder -> factory -> scenario -> example -> future seed/materializer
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
- **future seed/materializers** may consume examples and decide where and how to
  write durable state.

`@repo/examples` sits at the example step. It composes public package testing
surfaces and services into realistic local/development state descriptions. It
does not execute the future seed/materializer step itself.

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

Examples may gain flavors or configuration later, such as a small artifact
workflow, a larger SEC-1-style workspace, or optional chat/agent trails. Those
options should tune a complete example, not create incomplete variants.

Examples do not write files, persist receipts, seed databases directly, expose
CLI commands, or own cleanup execution. They return importable, deterministic
data. Seed or materializer commands consume `@repo/examples` and decide how to
persist or clean up local state at the command boundary.

Scenario-local `testing/` helpers may materialize an example through real
package services for integration tests and local/development command consumers.
Those helpers are proof fixtures and approved testing surfaces, not package
runtime seed commands or cleanup executors.
Write-capable testing materializers require a validated local/development target
created by the testing adapter before any durable state is written. Command
surfaces such as `apps/cli` own environment parsing and then pass the validated
target into the materializer; direct imports cannot call the write path with
only a raw DB client.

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
```

`definition.ts` owns catalog metadata, `example.ts` owns the public in-memory
example constructor, `graph.ts` owns deterministic resolved graph construction,
and `testing/` proves the same shape can be materialized through real package
services.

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
pnpm --filter @repo/examples typecheck
```
