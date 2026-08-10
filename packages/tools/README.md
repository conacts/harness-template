# @repo/tools

Product tool primitives for the harness template.

`@repo/tools` defines the contract agents, chat flows, workflows, API routes,
and product packages can use to describe executable capabilities without
coupling themselves to arbitrary service calls.

## Scope

This package should own:

- tool definitions;
- tool descriptors;
- input and output schema validation;
- AI SDK-aligned `toolName`, `needsApproval`, and `strict` metadata;
- AI SDK `FlexibleSchema` input and output schemas;
- AI SDK tool pass-through fields such as `inputExamples`,
  input streaming hooks, provider options, and `toModelOutput`;
- package action and permission metadata;
- dynamic registration helpers;
- in-memory registry/service behavior for tests and future agents;
- package-specific typed errors.

This package should not own HTTP routes, CLI commands, app process wiring, or
product-specific tool implementations.

Product tool implementations should stay co-located with their owning package,
for example:

```text
packages/invoices/src/tools/send-invoice.ts
packages/documents/src/tools/parse-document.ts
```

Those files can import `defineTool` from this package and keep product
permissions, schemas, and execution logic next to the product behavior.

## Usage

```ts
import { defineTool } from "@repo/tools"
import { Effect } from "effect"
import { z } from "zod/v4"

export const parseDocumentTool = defineTool({
  id: "documents.parse",
  toolName: "documents_parse",
  description: "Parse a document version.",
  inputSchema: z.object({
    documentVersionId: z.string(),
  }),
  outputSchema: z.object({
    parseRunId: z.string(),
  }),
  requiredActionIds: ["documents.version.parse"],
  requiredPermissions: [{ resource: "documents", permissions: ["parse"] }],
  needsApproval: false,
  strict: true,
  executeEffect: ({ input }) =>
    Effect.succeed({
      parseRunId: `parse_${input.documentVersionId}`,
    }),
})
```

`requiredActionIds` names the product actions a registered implementation may
invoke. The agent execution kernel combines those registry-owned action ids
with the authorized run's permission snapshot; callers cannot widen either the
product action list or the delegated permission grants at execution time.

Schemas may be Zod schemas or another AI SDK `FlexibleSchema`. Direct
Effect-backed execution validates with async Zod parsing when available, AI SDK
lazy schemas, standard-schema validators, or a schema-provided `validate`
function. Non-Zod schemas must provide runtime validation if they will be
executed through `executeToolEffect`, `createRegisteredTool`, or the service
registry.

Direct execution through `executeToolEffect` preserves typed product errors.
Dynamic execution through `createRegisteredTool` wraps non-tool product
errors into `ToolExecutionError`, giving agents a single tool-boundary error
shape instead of arbitrary package failure types.

Use `createToolsService` when tests or future agent runtime code need a small
registry with `listToolsEffect`, `getToolEffect`, and `executeToolEffect`.

## AI SDK Adapter

Use `toAiSdkTool` or `toAiSdkTools` from `@repo/tools/ai-sdk` at the model or
agent boundary:

```ts
import { createAiSdkToolApproval, toAiSdkTools } from "@repo/tools/ai-sdk"

const aiSdkOptions = {
  getExecutionContext: () => ({
    organizationId: "org_123",
    actor: { type: "agent", id: "agent_run_123" },
  }),
}
const tools = toAiSdkTools([parseDocumentTool], aiSdkOptions)
const toolApproval = {
  [parseDocumentTool.toolName]: createAiSdkToolApproval(parseDocumentTool, aiSdkOptions),
}
```

The adapter returns AI SDK `tool(...)` definitions keyed by each tool's
`toolName` and rejects duplicate names before building the tool set.
Pass the matching `toolApproval` map to `generateText` or `streamText`; approval
policy no longer lives on the AI SDK tool object.
`packages/tools` owns Effect execution, validation, metadata, and typed tool
errors. The AI SDK owns model-side tool calling and streaming.

## Audit Boundary

Do not record audit events inside `packages/tools` at this stage. This package
does not know whether a tool call is a user-visible lifecycle event, an agent
step, a retry, or an implementation detail. Product packages should record
product lifecycle audit events, and `packages/agents` should eventually record
agent tool invocation ledgers.

This package should stay a light wrapper around AI SDK tools. Durable execution
history belongs in `packages/agents`, and product lifecycle audit events belong
in the package that owns the product behavior.
