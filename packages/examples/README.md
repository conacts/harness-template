# @repo/examples

Reusable example scenario contracts for the harness template.

This package owns local/development example scenario composition and typed
manifest output. Harness operator commands can run scenarios and persist seed
manifests, but this package does not seed durable database rows yet.

## Package Status

`incubating`

The package owns the first in-memory artifact-workflow scenario. The harness
can persist a run manifest for local/development operators; database-backed
seeding is intentionally deferred.

## Scope

This package should own:

- example scenario names and manifest vocabulary;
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
builders -> factories -> package scenarios -> example scenarios -> seed commands
```

Package-local builders, factories, and scenarios live in the owning package.
`@repo/examples` composes those public package surfaces into realistic local
application state once real example scenarios exist.

## Manifest Boundary

`ExampleScenarioManifest` is the durable handoff shape between an example scenario and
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

- `examplePackageStatus`;
- `exampleScenarioNames`;
- `ExampleScenarioName`;
- `ExampleScenarioManifest`;
- `createExampleScenarioManifest`;
- `createArtifactWorkflowExampleScenarioEffect`;
- typed example errors.

The local seed runner is exported from `@repo/examples/seed` instead of the
root package. Keep the root export focused on scenario contracts.

`createArtifactWorkflowExampleScenarioEffect` composes public package testing
surfaces for documents, evidence, exports, chat, agents, workspaces, and DB auth
records. It returns the created graph plus a manifest that operator tooling can
print or persist.

The first operator path lives in `@repo/harness`:

```sh
pnpm harness demo-data run artifact-workflow local-demo
pnpm harness demo-data cleanup local-demo
```

The command is local/development-only. It writes a manifest file under the
current worktree's ignored harness state directory and removes that manifest
during cleanup. It does not yet materialize durable database rows.

Do not add additional scenario folders as placeholders. Each scenario file must
own a real reusable graph.

## Verification

```sh
pnpm --filter @repo/examples test:unit
pnpm --filter @repo/examples typecheck
```
