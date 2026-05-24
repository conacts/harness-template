# @repo/examples

Reusable example contracts for the harness template.

This package owns local/development example composition and typed resolved
example output. It is an importable example source, not a command surface.

## Package Status

`incubating`

The package owns the first in-memory artifact-workflow scenario. Database-backed
materialization is intentionally deferred until a product needs it.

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
- journey/e2e assertions;
- package-local testing helpers that belong in the package owning the records.

Use this mental model:

```text
builders -> factories -> package scenarios -> example scenarios -> consumers
```

Package-local builders, factories, and scenarios live in the owning package.
`@repo/examples` composes those public package surfaces into realistic local
application state once real example scenarios exist.

## Resolved Example Boundary

`ResolvedExample` is the handoff shape between an example and whatever consumes
it. It records the created resource graph plus metadata so callers do not have
to infer what was created. Cleanup hints live in `ResolvedExample.metadata`
because they are future materializer guidance, not a persisted run receipt or
file lifecycle.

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
- `getExampleDefinition`;
- `createResolvedExample`;
- `createArtifactWorkflowExampleEffect`;
- typed example errors.

`exampleNames` is intentionally not a wish list. It must include only
implemented scenarios that `createExampleEffect` can execute.

`createArtifactWorkflowExampleEffect` composes public package testing
surfaces for documents, evidence, exports, chat, agents, workspaces, and DB auth
records. It returns the created graph plus a `ResolvedExample` that tests,
journeys, or future local materializers can consume directly.

Do not add additional scenario folders as placeholders. Each scenario file must
own a real reusable graph.

## Verification

```sh
pnpm --filter @repo/examples test:unit
pnpm --filter @repo/examples typecheck
```
