# Chat Package Design

`packages/chat` should own durable AI conversations. It should be inspired by
Vercel's chatbot structure, but adapted to this template's package, Effect,
audit, and immutability standards.

## Purpose

Chat is the durable transcript primitive for AI-facing interaction.

Every durable chat record should be scoped to an organization. Workspace scope
is optional, but when present it must be enforced consistently by service-level
authorization checks. Do not add transcript reads or writes that can cross
organization boundaries.

It should support:

- user messages;
- assistant messages;
- system messages;
- agent-authored messages;
- attachments;
- citations;
- in-progress streams;
- links to AI generations;
- links to agent runs;
- transcript reconstruction for API, CLI, harness, and future UI surfaces.

Chat should not mutate product state. It can record that a user requested an
action, or that an agent produced a result, but product packages own the actual
domain mutation.

## Initial Tables

Start with a small durable shape:

```text
conversation
conversation_participant
conversation_message
conversation_message_attachment
conversation_message_citation
conversation_stream
```

Defer these until agents/actions need them:

```text
conversation_action_request
conversation_action_result
conversation_context_snapshot
```

The AI SDK UI message part payload can carry early tool/action state while the
normalized action package shape is still being designed.

All tables in this package should include `organization_id` unless a table is a
pure static lookup. Child tables should either include `organization_id`
directly or be protected by service logic that verifies ownership through the
parent conversation before every operation. Prefer explicit organization ids on
durable child rows because they simplify cleanup, audits, and debugging.

## conversation

Suggested fields:

```text
id
organization_id
workspace_id nullable
title
status: active | archived
origin: user | agent | workflow | system
created_by_actor_type
created_by_actor_id
created_at
updated_at
archived_at nullable
```

No visibility or voting fields in v1. Those are UI/product features, not
template primitives.

## conversation_message

Suggested fields:

```text
id
conversation_id
organization_id
workspace_id nullable
role: user | assistant | system | agent | tool
source: human | ai | agent | system | tool
parts_json
metadata_json nullable
ai_generation_id nullable
agent_run_id nullable
created_by_actor_type
created_by_actor_id
created_at
```

Messages are immutable after creation. If edits become necessary later, add a
revision model or append a correction message. Do not update committed message
parts in place.

## conversation_stream

Suggested fields:

```text
id
conversation_id
organization_id
workspace_id nullable
status: pending | streaming | completed | failed | canceled
response_message_id nullable
ai_generation_id nullable
agent_run_id nullable
started_at
completed_at nullable
failed_at nullable
error_code nullable
error_message nullable
```

Stream rows can be mutable because they represent in-progress work. Completed
messages remain immutable.

## Tenant Invariants

All chat service methods should receive an explicit organization context.
Conversation children should verify the parent conversation belongs to the same
organization before writing messages, streams, attachments, citations, or
participant rows.

When `workspace_id` is present, service logic should verify the workspace
belongs to the same organization and that list/get operations apply the same
workspace boundary consistently. Attachments and citations must not link a
message to resources from another organization.

## Citations

Citations should exist early because the template is intended for
artifact-heavy SaaS products.

Suggested fields:

```text
id
conversation_message_id
organization_id
part_index nullable
resource_type
resource_id
source_span_id nullable
document_id nullable
document_chunk_id nullable
quote_hash nullable
metadata_json nullable
created_at
```

Citations should link assistant output to documents, document chunks, source
spans, evidence, URLs, or other durable resources. They should not duplicate
large source content.

## Service Surface

Initial service methods:

```ts
createConversationEffect
getConversationEffect
listConversationsEffect
archiveConversationEffect
addParticipantEffect
postMessageEffect
listMessagesEffect
attachMessageResourceEffect
recordMessageCitationEffect
startConversationStreamEffect
completeConversationStreamEffect
failConversationStreamEffect
```

Later, once agents exist:

```ts
generateAssistantTurnEffect
startAgentTurnEffect
recordActionRequestEffect
recordActionResultEffect
```

`generateAssistantTurnEffect` should only produce an assistant message or
action request. It should not directly mutate product state.

AI/tool-backed assistant turns should link to an execution ledger. In the final
model that ledger should usually be an `agent_run`; before `packages/agents`
exists, a direct `ai_generation_id` is acceptable. Deterministic system-created
assistant messages may not need an agent run if no model, tool, or delegated
work occurred.

## Audit Events

Minimum lifecycle events:

```text
conversation.created
conversation.archived
conversation.participant.added
conversation.message.posted
conversation.citation.recorded
conversation.stream.started
conversation.stream.completed
conversation.stream.failed
```

Required audit events should fail loudly. Do not make lifecycle audit
best-effort.

## First Package Journey

The first package-level test journey should prove:

```text
create conversation
add user participant
post user message
post assistant message
record citation
list transcript
verify audit events
```

The first AI-backed journey should prove:

```text
create conversation
post user message
start stream
call fake AI through packages/ai
complete stream
commit immutable assistant message
link ai_generation_id
list transcript
verify audit + AI generation + message record
```
