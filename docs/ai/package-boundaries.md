# Package Boundaries

The AI system should avoid one large package that owns everything. The template
needs small primitives with clear responsibilities.

## Boundary Summary

```text
AI package       = model/provider execution primitive
Chat package     = durable AI chat primitive
Agents package   = delegated work primitive
Tools package    = AI SDK-aligned product tool contract primitive
Runtime tools    = shared registry composition for runtime hosts
AI app           = long-running runtime host
```

AI generates text, structured output, and eventually streams. Chat records and
contextualizes interaction. Agents perform bounded work with durable policy and
steps. Tools describe the product capabilities agents are allowed to invoke.
`packages/agent-runtime-tools` composes product-owned tools into the registry
that runtime hosts share. `apps/ai` executes work; it does not own the durable
work model.

## Interaction Model

```mermaid
flowchart LR
  User["User message"] --> Chat["packages/chat<br/>committed transcript"]
  Chat --> Agents["packages/agents<br/>agent run ledger"]
  RuntimeTools["packages/agent-runtime-tools<br/>runtime registry composition"] --> Tools
  RuntimeTools --> Product
  Agents --> Tools["packages/tools<br/>registered tool contract"]
  Agents --> AI["packages/ai<br/>model execution ledger"]
  Tools --> Product["Product package<br/>domain mutation"]
  AI --> Agents
  Agents --> ChatResult["packages/chat<br/>assistant or tool message"]

  Chat -. "message.aiGenerationId" .-> AI
  Chat -. "message.agentRunId" .-> Agents
  Agents -. "toolInvocation.aiGenerationId" .-> AI
```

The common interactive path is:

```text
user message
  -> committed chat message
  -> agent run starts
  -> model/tool work records agent steps and tool invocations
  -> AI generations record provider calls
  -> assistant message commits after the run or stream succeeds
```

The same primitives also support headless work. A workflow, cron trigger, API
call, or queue consumer may start an agent run without a chat, then
optionally attach artifacts or post a summary back to chat later.

## Runtime Contract

Runtime engines are replaceable. Durable records are not.

`packages/agents` owns the durable run id. Any runtime host, including
`apps/ai`, Flue, Codex, or a future queue worker, should receive an
`agentRunId`, execute bounded work, and report lifecycle events back through
`@repo/agents`. Runtime-native ids such as Flue run ids may be stored as
metadata, but they must not become the public product contract.

The canonical model/tool loop is the AI SDK adapter behind `@repo/agents/sdk`.
Use it as the default path for agent execution, tool approval coordination, and
AI SDK stream compatibility. Flue may wrap that path when sandboxing, process
hosting, session setup, or shell isolation is useful, but Flue should not own
agent policy, tool registration, durable status, or model-call persistence.

The `apps/ai` executor loads existing durable runs, builds the
`@repo/agents/sdk` WorkflowAgent runtime context, adapts the shared
`@repo/agent-runtime-tools` definitions into AI SDK tools, and reports model
steps, tool invocations, completion, and failure through `packages/agents`.
It also calls `packages/ai` before every WorkflowAgent model step to create a
pending `ai_generations` row. The returned generation id is copied onto the
model step, related tool invocation records, and terminal model-step record,
then the generation is completed or failed through the AI package. A runtime
host may choose a different engine, but it must preserve that ledger invariant:
no meaningful model call without a durable AI generation record.
Flue remains a separate starter/process facade; it is not the durable product
run contract.

## Shared Security Invariants

Every durable AI, chat, and agent record should be organization-scoped. A
workspace id can be nullable, but when present it must belong to the same
organization as the parent record and the authenticated actor.

Service methods should receive an explicit authorization context and verify the
organization/workspace boundary before reading, writing, linking, or listing
records. Cross-organization links between AI generations, chats,
messages, agent runs, documents, citations, and artifacts are forbidden.

Raw provider payloads, raw customer documents, secrets, cookies, and hidden
chain-of-thought should not be stored in AI, chat, or agent rows by default. If a
large or sensitive payload must be retained, it should live behind the owning
package or storage adapter and be referenced by id, hash, source span, or
artifact metadata.

## packages/ai

`packages/ai` owns model execution and operation recording.

It should own:

- model provider adapters;
- model profile selection;
- fake, recorded, and live modes;
- `generateTextEffect`;
- `generateObjectEffect`;
- future `streamTextEffect` or stream provider primitive;
- token and latency metadata;
- durable AI generation rows;
- typed provider, validation, timeout, configuration, and repository failures.

AI operation rows should store operational metadata by default:

- organization id;
- optional workspace id;
- provider, model, and model profile;
- operation kind and mode;
- status and timestamps;
- prompt id and prompt version when available;
- request, correlation, workflow, and idempotency references when available;
- token usage, latency, and future cost metadata;
- input and output hashes;
- redacted input/output metadata;
- stable error code and sanitized error summary.

AI operation rows should not store raw prompts, raw documents, raw provider
request bodies, raw provider response bodies, headers, API keys, cookies,
secrets, hidden chain-of-thought, or unredacted customer content by default.
Large or sensitive payloads should be owned by the relevant product package or
storage adapter and referenced by id, hash, source span, or artifact metadata.

It should not own:

- chats;
- UI messages;
- assistant personas;
- agent runs;
- user-visible transcript policy;
- product tool execution;
- product-specific prompt text;
- evidence semantics.

Any package should be able to use `packages/ai` directly for its own
hyper-specific needs. Documents may use it for OCR or extraction. Evidence may
use it for citation checking. Product packages may use it for classification,
thread drafting, or structured outputs. The AI package should not force those
calls through chat or agents.

## packages/chat

`packages/chat` owns durable AI-facing chats.

Every chat table should be tenant-scoped. Require `organization_id`, allow
`workspace_id` only when the chat belongs to a workspace, and enforce
service-level authorization before reading or writing transcript state.

It should own:

- chats;
- participants;
- immutable committed messages;
- stream/session state for in-progress assistant output;
- AI SDK UI message payload persistence;
- attachments;
- citations;
- links from messages to AI generations and agent runs;
- transcript reconstruction;
- chat lifecycle audit events.

It should not own:

- provider SDK calls directly;
- product state mutation;
- tool execution;
- agent permission policy;
- UI rendering components.

The chat package is not a generic comments system. It is specifically for AI
user chats and agent-visible transcripts.

`packages/chat` is also a dependency island for Vercel Chat SDK 4.29. Keep its
direct `ai` dependency on the AI SDK v6 version required by the Chat SDK peer
contract. Do not import raw `ai` or `@ai-sdk/*` types into the durable ledger;
use repo-owned JSON schemas there. Chat SDK helpers, including `chat/ai`
conversion helpers, belong under `@repo/chat/sdk`.

The version split is intentional and must remain tested. `@repo/chat` can carry
Chat SDK 4.29 and AI SDK v6 only because `@repo/chat/sdk` is isolated from the
durable ledger and package root. `@repo/ai`, `@repo/agents`, and `@repo/tools`
should align on the same AI SDK v7 canary version until the Chat SDK can move
forward without pulling that dependency into the ledger.

## packages/agents

`packages/agents` owns durable delegated work.

Every agent table should be tenant-scoped. Require `organization_id`, allow
`workspace_id` only when the run belongs to a workspace, and snapshot delegated
permissions on each run so historical behavior does not depend on current user
or profile state.

It should own:

- reusable agent profiles;
- agent runs;
- permission snapshots;
- run steps;
- tool invocation ledgers;
- approval requests;
- artifacts produced by agent work;
- links to chats and messages when a run is interactive.

It should not own:

- low-level provider execution that belongs in `packages/ai`;
- durable chat message storage that belongs in `packages/chat`;
- product-specific tool logic;
- raw access to arbitrary product services.

Agents should invoke registered tools. The template should not allow an agent
run to call random package services without a durable tool id, policy, and
audit trail.

`packages/agents` owns the canonical AI SDK v7 runtime boundary. Translate
durable chat transcripts into v7 model messages here or in another runtime
adapter, not by sharing Chat SDK v6 message types through the package graph.

AI SDK runtime imports belong under `packages/agents/src/sdk/`. The root package
export and ledger/service files should not import `ai`, `@ai-sdk/*`,
`@repo/chat`, or `@repo/ai`. Runtime hosts should import `@repo/agents/sdk`
instead of building parallel agent loops around the same ledger.

## packages/tools

`packages/tools` owns the reusable AI SDK-aligned tool contract.

It should own:

- durable tool ids;
- AI SDK tool names;
- AI SDK `FlexibleSchema` input schemas;
- AI SDK `FlexibleSchema` output schemas;
- permission requirements;
- `needsApproval` metadata;
- `strict` metadata;
- safe `toModelOutput` conversion hooks when model-facing output differs from
  product-facing output;
- descriptor validation;
- AI SDK `tool(...)` adapter helpers;
- dynamic tool registration;
- agent-safe execution boundaries.

It should not own:

- product tool implementations;
- product prompt text;
- product-specific permission decisions beyond metadata shape;
- tool UI components;
- provider SDK calls;
- audit or queue behavior for product tools.

Keep audit out of `packages/tools` until the owning package is clear. Product
packages should emit product lifecycle audit events. `packages/agents` should
own the durable record that an agent invoked a tool. `packages/tools` should
remain the reusable contract and validation layer between those systems and the
AI SDK.

Concrete product tools should be co-located with their owning package:

```text
packages/documents/src/tools/parse-document.ts
packages/invoices/src/tools/send-invoice.ts
```

Those tools can import `defineTool` from `@repo/tools`, keep their schemas
and permission metadata next to product behavior, and use
`@repo/tools/ai-sdk` only at the model or agent boundary that needs AI SDK
`tool(...)` objects.

The root `@repo/tools` export should stay runtime-adapter free. AI SDK runtime
imports belong in `@repo/tools/ai-sdk`, while root types may stay aligned with
AI SDK tool vocabulary.

Use `pnpm gen tool` to create this shape. The generator should be preferred
over hand-written starter files because it encodes descriptor tests, direct
Effect execution tests, AI SDK adapter tests, package exports, and the current
no-audit/no-tool-set boundary.

## packages/agent-runtime-tools

`packages/agent-runtime-tools` owns shared runtime tool-set composition.

It should own:

- product tool registry composition used by `apps/api`, `apps/ai`, and future
  workers;
- named agent flow presets that map product flow ids to profile payloads,
  allowed tool ids, permission defaults, and policy metadata;
- dependency injection points for product tool services in tests or custom
  runtimes;
- local harness dev tool inclusion behind an explicit runtime flag.

It should not own:

- concrete product tool implementations;
- agent run state;
- model calls;
- product-specific authorization logic;
- app process wiring.

Product tools remain in their owning packages, such as
`packages/exports/src/tools/` or `packages/workspaces/src/tools/`. Runtime hosts
should import `@repo/agent-runtime-tools` instead of reconstructing the same
registry in `apps/*`.

## apps/ai

`apps/ai` owns long-running process hosting for agent execution.

It should own:

- process startup, health, and deployment scripts;
- internal execution routes for existing `agentRunId` values;
- service-token validation for internal dispatch from `apps/api`;
- runtime-specific adapters such as Flue or sandbox workers;
- runtime environment validation for process-only settings;
- service-to-service dispatch handling from `apps/api`, workflows, or queues.

It should not own:

- durable agent profiles, runs, steps, approvals, or artifacts;
- durable tool descriptors or product tool implementations;
- low-level model/provider execution records;
- public authenticated product APIs;
- product state mutation outside registered tools.

The default execution path should use `@repo/agents/sdk`. Flue-specific routes
can remain available behind explicit facade paths for experimentation, but the
app should not mount Flue's native API at the product root. The public product
contract should be durable `agentRunId`-based APIs exposed through
`packages/api`.

## Product Packages

Product packages own product meaning:

- prompt ids;
- prompt versions;
- prompt text;
- schemas requested from AI;
- product output interpretation;
- product tools;
- product state changes.

They may call `packages/ai` directly when they only need model execution. They
may call `packages/chat` when they need a durable transcript. They may call
`packages/agents` when work needs delegated execution, permission snapshots,
steps, approvals, or artifacts.

## Forbidden Coupling

- Do not import provider SDKs outside `packages/ai` unless a new provider
  boundary is documented.
- Do not put product prompts in `packages/ai`.
- Do not mutate product state from `packages/chat`.
- Do not store React component state as the durable message format.
- Do not treat in-progress streamed text as an immutable committed message.
- Do not make agent permissions implicit or derived only from current user
  state. Snapshot them on the run.
