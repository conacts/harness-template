# AI Chat Agents Roadmap

This roadmap is intentionally staged. The goal is to build the kernel without
letting the template become a finished vertical product.

## Slice 0: Documentation Contract

Status: current document set.

Outputs:

- AI/chat/agents boundaries.
- UIMessage persistence rule.
- immutable committed message rule.
- streaming state rule.
- execution ledger direction for AI/tool-backed assistant turns.
- citations model direction.
- tenant, retention, reasoning, and tool-boundary safety defaults.

## Slice 1: Chat Ledger

Create `packages/chat` before UI streaming becomes the center of gravity.

Minimum outputs:

- DB tables for conversation, participant, message, attachment, citation, and
  stream.
- Effect service and repository.
- memory test repository.
- package-local `src/audit/`.
- immutable message behavior.
- UIMessage part validation and persistence.
- package README and local `AGENTS.md`.
- unit and repository integration tests.

No UI yet.

## Slice 2: Transcript, Citation, Audit Journey

Add the first package-level user journey over the chat ledger.

Journey:

```text
create conversation
add participant
post user message
post assistant message
record citation
list transcript
verify audit events
```

This proves the durable ledger before model streaming exists.

## Slice 3: Chat API Visibility

Expose the smallest API path.

Potential endpoints:

```text
POST /conversations
GET /conversations/:id
POST /conversations/:id/messages
GET /conversations/:id/messages
POST /conversations/:id/citations
```

Keep the API routes thin. They should parse input, attach auth context, call
`packages/chat`, and serialize responses.

## Slice 4: AI Streaming Primitive

Add the smallest streaming capability to `packages/ai` without turning it into
chat.

Potential outputs:

- `streamTextEffect` provider primitive;
- fake streaming provider behavior;
- durable AI generation row transitions for streaming text;
- tests for completed and failed streams;
- no UI message persistence inside `packages/ai`.

Open design point: whether `packages/ai` should expose raw text chunks only or
an adapter that can be consumed by AI SDK UI message streams. The current
preference is raw provider execution plus enough metadata for chat/agents to
compose UI streams.

## Slice 5: AI-Backed Assistant Turn

Add a fake-first assistant turn through chat and AI.

Journey:

```text
create conversation
post user message
start stream
call fake AI
complete stream
commit assistant message
link ai_generation_id
verify audit + AI generation + transcript
```

This can start as package tests before API streaming exists.

## Slice 6: Minimal Tool Boundary

Status: `packages/tools` shell exists.

Use `packages/tools` as the smallest registered tool boundary before agent
runs start calling product code.

Minimum outputs:

- durable tool id;
- AI SDK tool name;
- input schema;
- output schema;
- required permissions;
- `needsApproval`;
- `strict`;
- execution function;
- descriptor validation;
- dynamic registry/service for tests and future agents.

The point is to prevent agent execution from being designed around arbitrary
service calls.

## Slice 7: Agents Ledger

Create `packages/agents`.

Minimum outputs:

- agent profile table;
- agent run table;
- permission snapshot table or JSON field;
- run step table;
- tool invocation table;
- approval request table;
- artifact table;
- `packages/tools` integration for tool invocation descriptors;
- Effect service and repository;
- memory test repository;
- package-local audit behavior;
- unit and repository integration tests.

No browser tool UI yet.

## Slice 8: Agent Turn Integration

Make assistant turns agent-backed.

Journey:

```text
post user message
start agent run
record agent step for model call
call fake AI
commit assistant message
complete agent run
verify audit + AI generation + agent run + transcript
```

At this point, every AI/tool-backed assistant turn should link to an execution
ledger, preferably an `agentRunId`. Pure deterministic assistant messages or
system-authored messages may not need a run if no model, tool, approval, or
delegated work occurred.

## Slice 9: Browser Rendering

Only after the package and API contracts are stable, add UI.

Use AI Elements in the React surface:

- `Conversation`;
- `Message`;
- `MessageResponse`;
- `Tool`;
- `PromptInput` if needed.

Do not build custom markdown rendering from scratch.

## Slice 10: Product Tools

Design product tool registration after chat and agents prove the execution
model.

The tool registry should define:

- durable tool id;
- AI SDK tool name;
- input schema;
- output schema;
- required permissions;
- `needsApproval` policy;
- `strict` schema mode;
- idempotency behavior;
- audit behavior;
- optional queue/workflow behavior.

Until then, agents should use explicitly injected fake tools in tests.

## First End-To-End Kernel Journey

Target journey:

```text
create organization
create workspace
create conversation
post user request
start agent run from conversation
agent invokes fake tool
record tool result
post assistant summary
verify audit + AI generation + agent steps + transcript
```

This should become a deterministic Vitest journey before UI work.

## Deferred

- chat votes;
- public/private chat visibility;
- full MCP tool registry;
- full MCP tool registry;
- product-specific agent profiles;
- UI artifact side panels;
- resumable remote stream infrastructure;
- live model eval gates.
