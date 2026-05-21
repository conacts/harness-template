# Package Boundaries

The AI system should avoid one large package that owns everything. The template
needs small primitives with clear responsibilities.

## Boundary Summary

```text
AI package       = model/provider execution primitive
Chat package     = durable AI conversation primitive
Agents package   = delegated work primitive
```

AI generates text, structured output, and eventually streams. Chat records and
contextualizes interaction. Agents perform bounded work with durable policy and
steps.

## Shared Security Invariants

Every durable AI, chat, and agent record should be organization-scoped. A
workspace id can be nullable, but when present it must belong to the same
organization as the parent record and the authenticated actor.

Service methods should receive an explicit authorization context and verify the
organization/workspace boundary before reading, writing, linking, or listing
records. Cross-organization links between AI generations, conversations,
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

- conversations;
- UI messages;
- assistant personas;
- agent runs;
- user-visible transcript policy;
- product action execution;
- product-specific prompt text;
- evidence semantics.

Any package should be able to use `packages/ai` directly for its own
hyper-specific needs. Documents may use it for OCR or extraction. Evidence may
use it for citation checking. Product packages may use it for classification,
thread drafting, or structured outputs. The AI package should not force those
calls through chat or agents.

## packages/chat

`packages/chat` owns durable AI-facing conversations.

Every chat table should be tenant-scoped. Require `organization_id`, allow
`workspace_id` only when the conversation belongs to a workspace, and enforce
service-level authorization before reading or writing transcript state.

It should own:

- conversations;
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
- action execution;
- agent permission policy;
- UI rendering components.

The chat package is not a generic comments system. It is specifically for AI
user conversations and agent-visible transcripts.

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
- tool/action invocation ledgers;
- approval requests;
- artifacts produced by agent work;
- links to conversations and messages when a run is interactive.

It should not own:

- low-level provider execution that belongs in `packages/ai`;
- durable conversation message storage that belongs in `packages/chat`;
- product-specific action logic;
- raw access to arbitrary product services.

Agents should invoke registered actions or explicitly injected temporary tool
adapters. The template should not allow an agent run to call random package
services without a durable action id, policy, and audit trail.

Do not defer the action boundary so far that agents are designed around
arbitrary service calls. Before a full `packages/actions` exists, agents should
still use a minimal registered tool/action interface in tests:

```ts
type RegisteredAgentAction = {
  readonly id: string
  readonly inputSchema: unknown
  readonly outputSchema: unknown
  readonly requiredPermissions: readonly string[]
  readonly requiresApproval: boolean
  readonly executeEffect: unknown
}
```

The exact implementation can change later, but the mental model should be
present from the first agent slice.

## Product Packages

Product packages own product meaning:

- prompt ids;
- prompt versions;
- prompt text;
- schemas requested from AI;
- product output interpretation;
- product actions;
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
