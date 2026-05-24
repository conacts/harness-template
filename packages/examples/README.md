# @repo/examples

Reusable example scenario contracts for the harness template.

This package owns local/development example scenario composition and typed
manifest output. It is an importable scenario source, not a command surface.

## Package Status

`incubating`

The package owns the first in-memory artifact-workflow scenario. Database-backed
materialization is intentionally deferred until a product needs it.

## Scope

This package should own:

- example scenario names and manifest vocabulary;
- an implemented scenario catalog with a default scenario selection;
- manifest helper functions that keep scenario output deterministic;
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

## Manifest Boundary

`ExampleScenarioManifest` is the durable handoff shape between an example
scenario and whatever consumes it. It records created resource ids, cleanup
hints, and optional metadata so callers do not have to infer the graph shape.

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

- `createExampleScenarioEffect`;
- `examplePackageStatus`;
- `exampleScenarioNames`;
- `exampleScenarioDefinitions`;
- `defaultExampleScenarioName`;
- `ExampleScenarioName`;
- `ExampleScenarioDefinition`;
- `ExampleScenarioManifest`;
- `getExampleScenarioDefinition`;
- `createExampleScenarioManifest`;
- `createArtifactWorkflowExampleScenarioEffect`;
- typed example errors.

`exampleScenarioNames` is intentionally not a wish list. It must include only
implemented scenarios that `createExampleScenarioEffect` can execute.

`createArtifactWorkflowExampleScenarioEffect` composes public package testing
surfaces for documents, evidence, exports, chat, agents, workspaces, and DB auth
records. It returns the created graph plus a manifest that tests, journeys, or
future local materializers can consume directly.

Do not add additional scenario folders as placeholders. Each scenario file must
own a real reusable graph.

## Verification

```sh
pnpm --filter @repo/examples test:unit
pnpm --filter @repo/examples typecheck
```
