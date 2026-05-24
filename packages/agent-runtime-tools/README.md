# @repo/agent-runtime-tools

Shared registry composition for agent runtime hosts.

This package was generated with:

```sh
pnpm gen package --args name=agent-runtime-tools,kind=incubator
```

## Package Status

`incubator` (Incubating)

This package does not own product behavior or durable state. It composes
product-owned `@repo/tools` adapters into the runtime registry that `apps/api`,
`apps/ai`, and future workers can share.

## Boundary

- `packages/agents` owns durable agent runs, steps, tool invocations,
  approvals, and artifacts.
- `packages/tools` owns the reusable descriptor, validation, registry, and AI
  SDK adapter primitives.
- Product packages own concrete tools under `src/tools/`.
- `packages/agent-runtime-tools` composes those concrete tools into runtime
  tool sets.
- `apps/api` and `apps/ai` consume this package; they should not build their
  own product tool registries.

## Current Registry

Product tools:

- `exports.create_markdown`, owned by `@repo/exports`.
- `workspaces.get`, owned by `@repo/workspaces`.

Local harness tools:

- `harness.echo`, loaded only when `includeHarnessDevTools` is true.

## API

Use `createAgentRuntimeProductToolDefinitions` when an AI SDK runtime needs the
schema-carrying tool definitions. Use `createAgentRuntimeProductToolsService`
when a runtime needs the registered descriptor/execution service for agent
policy checks. Use `createAgentRuntimeToolsService` when local harness dev tools
may be included behind the explicit flag.

The default package name is `@repo/agent-runtime-tools`; runtime hosts pass a
host-specific `packageName` so health checks identify the consumer.

## Product Flows

Named product flows are profile/run presets. They do not add product-specific
routes; callers still create profiles through `POST /agents/profiles` and start
runs through `POST /agents/runs`.

Current flow ids:

- `document.parse-and-summarize`
- `evidence.check-support`
- `export.draft-markdown`
- `workspace.daily-digest`

Use `listAgentRuntimeFlowDefinitions` to inspect available flows,
`findAgentRuntimeFlowDefinition` or `isAgentRuntimeFlowId` for raw user input,
`createAgentRuntimeFlowProfileInput` to create the durable profile payload, and
`createAgentRuntimeFlowRunDefaults` to get the allowed tool ids, permission
snapshot, and policy metadata for a run. Document and evidence flows currently
use only the shared `workspaces.get` tool until product-owned document/evidence
tools are added to the registry.
