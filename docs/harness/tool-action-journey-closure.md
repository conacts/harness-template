# Tool, Action, And Journey Closure

This guide defines the closure loop for product capabilities that can be used
by humans, agents, tools, APIs, CLIs, SDKs, workflows, or the harness.

Use it before adding a new public mutation, exposing a capability as an AI SDK
tool, expanding `actions:check`, or updating generator rails.

## Vocabulary

```text
Action = product capability
Tool = AI/agent-callable adapter for a capability
Journey = executable proof that capabilities work together
```

An action says what the product can do. A tool is one possible invocation
surface for that action. A journey proves the capability works through the
application boundary and leaves the expected durable state behind.

## Closure Loop

```mermaid
flowchart LR
  Action["Action manifest"]
  Surface["API / CLI / SDK / harness / workflow / tool surface"]
  Service["Owning service"]
  State["Durable product state"]
  Audit["Required audit events"]
  Agent["Optional agent/tool invocation"]
  Journey["Journey proof"]
  Checker["actions:check coverage"]

  Action --> Surface
  Surface --> Service
  Service --> State
  Service --> Audit
  Action --> Agent
  Agent --> Service
  Journey --> Surface
  Journey --> Agent
  Journey --> State
  Journey --> Audit
  Checker --> Action
  Checker --> Surface
  Checker --> Journey
```

A capability is closed when:

- the owning package declares the action;
- every public invocation surface is declared with structured metadata;
- mutations declare required permissions;
- mutations declare required audit expectations, or explicitly opt out with a
  reason;
- tool-linked actions declare the concrete tool id and AI SDK tool name;
- the tool descriptor exists in the owning package when the action is
  agent-callable;
- a journey proves the important path through API/harness/runtime boundaries;
- the journey verifies durable records and required audit events;
- `pnpm actions:check` can validate the stable references that have catalogs.

## Ownership Rules

Actions live with the package that owns the product behavior.

```text
packages/<owner>/src/actions.ts
```

Tools live with the package that owns the product behavior.

```text
packages/<owner>/src/tools/<tool-name>.ts
```

Journeys live in `packages/journeys` when they cross packages, require the
running API, or prove agent/tool behavior. Package-local tests still cover
units, repositories, and service behavior; journeys prove the user-facing or
agent-facing path.

`packages/actions` does not execute actions. `packages/tools` does not own
product behavior. `packages/agents` records delegated execution. The owning
product package still owns the service call and durable state transition.

## Action Checklist

For each public product capability, define an action with:

- stable dotted id, such as `exports.create`;
- owner, such as `@repo/exports`;
- kind: `query`, `mutation`, `workflow`, or `system`;
- visibility: public unless it is intentionally internal;
- structured surfaces, such as `{ operationId: "createExport", type: "api" }`;
- permission requirements for mutations and sensitive reads;
- audit expectations for mutations, or an explicit audit opt-out reason;
- journey requirements for important product paths.

Do not use an action as an executor. It is metadata for capability identity,
coverage, permissions, audit expectations, and proof expectations.

## Tool Checklist

Add a tool only when an agent or assistant should be allowed to invoke the
capability directly.

The tool should:

- live under the owning package's `src/tools/` directory;
- import `@repo/tools`;
- use AI SDK vocabulary: tool id, tool name, input schema, output schema,
  approval requirement, and execution context;
- call the owning package service, not API routes or app runtime code;
- keep product mutation inside the owning service;
- return a narrow output that agents can record without raw secrets or raw
  customer data;
- avoid recording audit itself unless the tool owns a separate product-visible
  lifecycle.

The matching action must declare both a structured tool surface and top-level
tool metadata:

```ts
defineAction({
  id: "exports.create",
  surfaces: [
    { operationId: "createExport", type: "api" },
    {
      id: "exports.create_markdown",
      toolName: "exports_create_markdown",
      type: "tool",
    },
  ],
  tool: {
    id: "exports.create_markdown",
    toolName: "exports_create_markdown",
  },
})
```

The tool id is the stable product/tool identity. The tool name is the AI SDK
name used at runtime.

## Journey Checklist

A closure journey should prove the smallest meaningful product loop.

For a normal API-backed action, prove:

- setup through reusable fixtures;
- API or harness invocation;
- durable state;
- required audit events;
- read path or list path when that is part of the user-visible result.

For an agent-callable tool, also prove:

- an agent run can start with the tool id in its allowed tool set;
- tool invocation is recorded before/after execution as appropriate;
- the concrete tool executes and returns a typed result;
- agent steps/artifacts reference the product output;
- the product row, storage object, audit events, and agent ledger agree.

Journeys should not reach directly into package repositories for behavior that
already has an API surface. Direct DB reads are acceptable for setup, cleanup,
or side-effect verification that has no API route yet.

## Current Example

`exports.create` is the reference closure example.

The action lives in `packages/exports/src/actions.ts` and declares:

- API surface: `createExport`;
- tool surface: `exports.create_markdown` /
  `exports_create_markdown`;
- permission requirement: `export_artifact:create`;
- audit expectations: `export.created` and `export.completed`;
- journeys: `exports.markdown` and `exports.agent-tool`.

The tool lives in
`packages/exports/src/tools/create-markdown-export.ts`. It uses `@repo/tools`,
calls `ExportsService.renderAndStoreExportEffect`, and returns a completed
Markdown export artifact record summary.

The closure journey lives in `packages/journeys/src/flows/agent-export.ts` and
is exercised by `packages/journeys/src/journeys/agent-export.e2e.test.ts`. It
creates an agent profile, starts a run with `exports.create_markdown` allowed,
records the pending tool invocation, executes the concrete tool, records the
completed invocation, records an agent step and artifact, completes the run, and
verifies the export artifact and storage object.

That is the shape future product-owned tools should copy.

## Audit Boundary

Audit belongs to the lifecycle service that owns the product state transition.

Tools should not bypass package services to write product rows directly. A tool
can pass actor/context metadata into the service so the service records the
right audit event. The action declares audit expectations. The journey verifies
the audit event. `packages/tools` remains a schema/execution primitive and does
not become an audit framework.

This keeps the boundary stable:

```text
tool execution -> owning service -> product state + audit
agent ledger -> records delegated execution
journey -> verifies both product state and execution state
```

## Before Expanding actions:check

Only make a new checker catalog required when the source of truth is stable.

Before requiring coverage for a surface type, confirm:

- the owning package action manifests are complete enough to be treated as
  authoritative;
- the catalog can be derived from real source files, not copied string lists;
- internal actions cannot satisfy required public coverage;
- failure messages name the missing reference;
- at least one package has a passing journey proving the standard;
- generators or docs teach new packages how to satisfy the standard.

Prefer package-by-package enforcement. A noisy global check that teams work
around is worse than a narrower check that protects one mature domain.

## Anti-Patterns

Avoid these:

- adding a tool without an action surface;
- declaring a tool surface without a concrete tool descriptor;
- adding a public mutation without permissions and audit expectations;
- treating journeys as unit tests;
- treating actions as executors;
- putting product tools in `packages/tools`;
- putting product mutation in `packages/agents`;
- letting the tool primitive record lifecycle audit events for another package;
- expanding checker strictness before the package manifest and journey are
  ready.

