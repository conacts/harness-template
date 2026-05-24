# @repo/demo-data

Reusable demo-data scenario contracts for the harness template.

This package owns local/development demo-data scenario composition and typed
manifest output. It does not seed a database yet and does not expose a harness
or CLI command in the current slice.

## Package Status

`incubating`

The package owns the first in-memory artifact-workflow scenario. Operator
commands and database seeding are intentionally deferred.

## Scope

This package should own:

- demo scenario names and manifest vocabulary;
- manifest helper functions that keep scenario output deterministic;
- package-specific typed errors;
- future local/development scenario composition.

This package should not own:

- product services or product state transitions;
- database schema, repositories, or migrations;
- harness or CLI command implementations;
- journey/e2e assertions;
- package-local testing helpers that belong in the package owning the records.

Use this mental model:

```text
builders -> factories -> package scenarios -> demo scenarios -> seed commands
```

Package-local builders, factories, and scenarios live in the owning package.
`@repo/demo-data` composes those public package surfaces into realistic local
application state once real demo scenarios exist.

## Manifest Boundary

`DemoScenarioManifest` is the durable handoff shape between a demo scenario and
operator tooling. It records created resource ids, cleanup hints, and optional
metadata. Future harness or CLI commands should print or persist this manifest
instead of requiring users to infer what was created.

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

- `demoDataPackageStatus`;
- `demoScenarioNames`;
- `DemoScenarioName`;
- `DemoScenarioManifest`;
- `createDemoScenarioManifest`;
- `createArtifactWorkflowDemoScenarioEffect`;
- typed demo-data errors.

`createArtifactWorkflowDemoScenarioEffect` composes public package testing
surfaces for documents, evidence, exports, chat, agents, workspaces, and DB auth
records. It returns the created graph plus a manifest that operator tooling can
later print or persist.

Do not add additional scenario folders as placeholders. Each scenario file must
own a real reusable graph.

## Verification

```sh
pnpm --filter @repo/demo-data test:unit
pnpm --filter @repo/demo-data typecheck
```
