# Actions

`packages/actions` owns source-declared product capability manifests.

The action manifest is a map of meaningful product behavior. It is not an
executor, service layer, workflow runner, tool runtime, API router, CLI surface,
or journey runner.

## Mental Model

```text
Action = product capability
Tool = AI/agent-callable adapter for a capability
Journey = executable proof that capabilities work together
```

An action answers: "what can the product do?"

Examples:

- `workspaces.create`
- `documents.version.parse`
- `evidence.claim.support_status.update`
- `agents.run.start`
- `chats.message.post`

Actions should be stable, boring, and product-facing. They describe capability
identity, ownership, visibility, invocation surfaces, permission expectations,
audit expectations, journey expectations, and optional tool linkage.

## Actions

An action is a product capability.

Actions are declared in the package that owns the behavior. For packages, use a
package-local `src/actions.ts` file and add that package's manifest to the root
`actions.manifest.ts` file.

Actions should declare:

- stable dotted id;
- owner package or app id;
- kind: `query`, `mutation`, `workflow`, or `system`;
- public or internal visibility;
- invocation surfaces such as API, CLI, SDK, harness, tool, workflow, or cron;
- required permissions for mutations;
- expected audit events for mutations, or an explicit opt-out reason;
- journey requirements proving the capability works;
- tool id/name when the action is exposed to AI or agents as a tool.

Actions should not:

- execute product behavior;
- import repositories or service factories;
- record audit events;
- call provider SDKs;
- know API route implementation details beyond declared surface metadata;
- replace product package services.

## Tools

A tool is an AI/agent-callable adapter for a product capability.

Tools live with the package that owns the product behavior, usually under
`packages/<owner>/src/tools/`. They import `@repo/tools`, define AI SDK-aligned
schemas and names, and call the owning package's service.

The action remains the product capability. The tool is one possible invocation
surface for that capability.

For example:

```text
documents.version.parse = action
parseDocumentVersion = tool adapter for an agent or assistant
```

Tool-linked actions must declare a `tool` surface and a tool reference in the
action manifest. This keeps agent-callable behavior visible to coverage checks
without making `packages/actions` execute tools directly.

## Journeys

A journey is executable proof.

Journeys live in `packages/journeys` when they cross package boundaries or need
the running API. They prove that actions work together through real harness
paths, not only through isolated unit tests.

Journeys should prove the business flow and durable side effects:

- API or harness invocation;
- service behavior;
- durable records;
- audit events;
- relevant agent/chat/tool/evidence/document side effects;
- cleanup and deterministic local resources.

Journeys should not become a replacement for unit tests, repository integration
tests, or API route tests. They prove the end-to-end product path.

## Relationship

Use this hierarchy:

```text
Action manifest
  declares product capability and expected surfaces

Tool
  adapts one action for AI or agent invocation

Journey
  proves one or more actions work through the application boundary
```

This gives the repository three separate checks:

- the manifest says the capability exists;
- the tool makes selected capabilities callable by agents;
- the journey proves the capability works in context.

## Current Checker

Run:

```sh
pnpm actions:check
```

The checker currently validates manifest shape. It does not yet prove that every
declared API route, CLI command, SDK method, harness command, workflow, cron job,
tool, or journey exists.

The expected future direction is coverage enforcement:

- public mutations have permission and audit expectations;
- public actions are referenced by journeys;
- tool-linked actions have generated or hand-authored tools;
- harness-exposed actions have at least one harness/API journey;
- API/CLI/SDK surfaces cannot drift silently from the manifest.
