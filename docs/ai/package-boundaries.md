# Package Boundaries

The AI system should avoid one large package that owns everything. The template
needs small primitives with clear responsibilities.

## Boundary Summary

```text
AI package       = model/provider execution primitive
Chat package     = durable AI chat primitive
Agents package   = delegated work primitive
Tools package    = AI SDK-aligned product tool contract primitive
```

AI generates text, structured output, and eventually streams. Chat records and
contextualizes interaction. Agents perform bounded work with durable policy and
steps. Tools describe the product capabilities agents are allowed to invoke.

## Interaction Model

```mermaid
flowchart LR
  User["User message"] --> Chat["packages/chat<br/>committed transcript"]
  Chat --> Agents["packages/agents<br/>agent run ledger"]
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

Caller-supplied `aiGenerationId` and `agentRunId` values are owner-verified
through structural ports before a message or stream transaction. Application
composition supplies the AI generation and Agent run readers; Chat must not
import their repositories. Both readers receive the resolved Chat organization,
and workspace equality is exact, including `null`, so organization-only and
workspace-scoped records cannot be mixed.

The root `@repo/chat` and `@repo/chat/testing` entry points stay
provider-neutral. Documents, Evidence, and Storage owner composition is
available only from the explicit `@repo/chat/owner-validation` subpath.
Provider-neutral defaults fail closed for supported owner resource types until
the application supplies that adapter or equivalent narrow readers. Agents
exports `createAgentRunTargetReader` so application composition does not repeat
the field translation between Chat's run-reader port and the Agents
resource-link service.

`packages/chat` uses Vercel Chat SDK 4.34, whose peer contract supports AI SDK
v7. Keep its direct `ai` dependency aligned with `@repo/ai`, `@repo/agents`,
and `@repo/tools`. Do not import raw `ai` or `@ai-sdk/*` types into the durable
ledger; use repo-owned JSON schemas there. Chat SDK helpers, including
`chat/ai` conversion helpers, belong under `@repo/chat/sdk`.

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

Caller-supplied AI generation links on steps and tool invocations, including
approval-created invocations, are validated through an Agents-owned structural
port backed by the AI generation reader. Validation uses the authorized run's
organization and exact nullable workspace before any lifecycle write or audit.
Agents must not query the AI generation repository directly, and a missing
reader must fail closed.

`packages/agents` owns the AI SDK v7 runtime boundary. Translate durable chat
transcripts into v7 model messages here or in another runtime adapter, not by
sharing Chat SDK v6 message types through the package graph.

AI SDK runtime imports belong under `packages/agents/src/sdk/`. The root package
export and ledger/service files should not import `ai`, `@ai-sdk/*`,
`@repo/chat`, or `@repo/ai`.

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
