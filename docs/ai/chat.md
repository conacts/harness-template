# Chat Package Design

`packages/chat` should own durable AI chats. It should be inspired by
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

Chat should not mutate product state. It can record that a user requested a
tool invocation, or that an agent produced a result, but product packages own
the actual domain mutation.

## Initial Tables

Start with a small durable shape:

```text
chat
chat_participant
chat_message
chat_message_attachment
chat_message_citation
chat_stream
```

Defer these until agents/tools need them:

```text
chat_tool_request
chat_tool_result
chat_context_snapshot
```

The AI SDK UI message part payload can carry early tool state while the
normalized tools package shape is still being designed.

All tables in this package should include `organization_id` unless a table is a
pure static lookup. Child tables should either include `organization_id`
directly or be protected by service logic that verifies ownership through the
parent chat before every operation. Prefer explicit organization ids on
durable child rows because they simplify cleanup, audits, and debugging.

## chat

Suggested fields:

```text
id
organization_id
workspace_id nullable
title
status: active | archived
visibility: private | organization
origin: user | agent | workflow | system
created_by_actor_type
created_by_actor_id
created_at
updated_at
archived_at nullable
```

Voting and reaction fields are UI/product features, not template primitives.

## chat_message

Suggested fields:

```text
id
chat_id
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

Committed messages are the source of truth for transcript reconstruction. Do
not persist partial stream chunks as committed messages. Keep in-progress
assistant output in `chat_stream` or another runtime state surface, then
commit one immutable assistant message after validation succeeds.

Message role/source pairs must describe a coherent authoring path:

- `user` role uses `human` source;
- `assistant` role uses `ai` or `agent` source;
- `agent` role uses `agent` source;
- `system` role uses `system` source;
- `tool` role uses `tool` source.

AI-sourced messages require `ai_generation_id`. Agent- and tool-sourced
messages require `agent_run_id`. These links make generated transcript entries
traceable to the execution ledger that produced them.

Assistant messages produced directly by `packages/ai` should carry
`ai_generation_id`. Assistant, agent, or tool messages produced by
`packages/agents` should carry `agent_run_id`, and may also carry
`ai_generation_id` when the specific model call is known. This keeps chat as a
ledger of what was said while AI and agents remain the ledgers of how the
message was produced.

## chat_stream

Suggested fields:

```text
id
chat_id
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

Starting or completing a stream requires an active chat. Failing or
canceling a streaming row is allowed after archive so cleanup can finish without
reopening the transcript.

Streams should be treated as runtime lifecycle records. They can transition
from streaming to completed, failed, or canceled, but they should not become the
durable transcript. Completion should link the stream to the committed response
message through `response_message_id`.

## Participants

Participant identity must match `participant_type`:

- user participants require `user_id` and no `agent_profile_id`;
- agent participants require `agent_profile_id` and no `user_id`;
- assistant and system participants should not store either id.

## Tenant Invariants

All chat service methods should receive an explicit organization context.
Chat children should verify the parent chat belongs to the same
organization before writing messages, streams, attachments, citations, or
participant rows.

When `workspace_id` is present, service logic should verify the workspace
belongs to the same organization and that list/get operations apply the same
workspace boundary consistently. Attachments and citations must not link a
message to resources from another organization.

Chat attachment and citation writes must validate supported linked resources
through their owning packages before persisting transcript links:

- `document` and document chunk/source-span citation fields through
  `packages/documents`;
- `storage_object` and attachment `storage_object_id` through
  `packages/storage`;
- `evidence_claim` and `evidence_citation` through `packages/evidence`, using
  the caller's authorization context so workspace-scoped actors cannot link
  sibling-workspace evidence.

Chat stores the transcript link after those owner checks succeed. It should not
clone document, storage, or evidence ownership policy locally.

The root `@repo/chat` and `@repo/chat/testing` imports do not eagerly compose or
evaluate those owner packages. Application and server hosts that need the
repository defaults import
`createOwnerPackageChatLinkedResourceValidator` from the explicit
`@repo/chat/owner-validation` subpath. The provider-neutral default rejects
supported owner-backed resource types until that adapter or equivalent narrow
readers are supplied; unknown application resource types retain their existing
extension behavior.

Agent-run execution links use the structural Chat port. Compose it with
`createAgentRunTargetReader(createAgentsService(...))` from `@repo/agents`
instead of repeating resource-id and resource-type field translation in each
consumer.

Citation recording follows a fixed two-phase order:

1. authorize the caller;
2. preflight the Chat, message, and workspace through the root Chat repository,
   then validate the message part index;
3. ask Documents, Evidence, or Storage to validate the linked owner;
4. enter the lifecycle callback and repeat authoritative Chat, message, and
   workspace checks and message part-index validation;
5. write the citation and required Audit event.

This ordering keeps cross-package owner validation outside the lifecycle
transaction while preventing a stale preflight from becoming the authoritative
write check.

Product code should not insert chat child rows directly. The tables
duplicate `organization_id` and `workspace_id` for cleanup, audit, and
debugging, but package service/repository methods are the source of truth for
parent/child consistency while workspace scope remains nullable. Add composite
database constraints and DB-backed tests before introducing any lower-level
write path.

## Citations

Citations should exist early because the template is intended for
artifact-heavy SaaS products.

Suggested fields:

```text
id
chat_message_id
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
createChatEffect
getChatEffect
listChatsEffect
archiveChatEffect
addParticipantEffect
postMessageEffect
listMessagesEffect
attachMessageResourceEffect
recordMessageCitationEffect
startChatStreamEffect
completeChatStreamEffect
failChatStreamEffect
```

Later, once agents exist:

```ts
generateAssistantTurnEffect
startAgentTurnEffect
recordToolRequestEffect
recordToolResultEffect
```

`generateAssistantTurnEffect` should only produce an assistant message or
tool request. It should not directly mutate product state.

AI/tool-backed assistant turns should link to an execution ledger. In the final
model that ledger should usually be an `agent_run`; before `packages/agents`
exists, a direct `ai_generation_id` is acceptable. Deterministic system-created
assistant messages may not need an agent run if no model, tool, or delegated
work occurred.

## Persistence Composition

`createChatService` supports `database | direct | custom-transaction`.
Omitting `persistenceMode` selects `database`, whose package-owned runner uses
one transaction executor for the Chat write and required Audit event.

`direct` is an explicit fail-loud/non-atomic mode for tests, adapters, and
experiments. If the Chat write completes before required Audit fails, that Chat
write remains. `custom-transaction` requires both a root `getRepository`
resolver and `runLifecycleTransactionEffect`. The custom runner supplies the
transaction-scoped Chat repository and Audit service, and its caller owns and
must prove any atomicity claim.

Direct and custom composition must expose a stable root Chat logical store that
stays aligned with the lifecycle runner's logical store. The root and
lifecycle-callback repositories may be different adapter objects. Returning a
fresh isolated repository on each resolution violates this contract because a
service operation can perform root preflight reads before its lifecycle
callback.

The lifecycle callback repository is intentionally narrowed to audited
transition reads and writes. Transcript/list reads, linked-resource owner
validation, and unaudited attachment writes remain on the root Chat repository
or owning package boundary in every persistence mode.

## Audit Events

Minimum lifecycle events:

```text
chat.created
chat.archived
chat.participant.added
chat.message.posted
chat.citation.recorded
chat.stream.started
chat.stream.completed
chat.stream.failed
chat.stream.canceled
```

Required audit events should fail loudly. Do not make lifecycle audit
best-effort.

Audited chat lifecycle writes use `packages/chat/src/service/transactions/`.
The callback contains only the authoritative owner and state reads or
validations needed by that transition, the durable Chat ledger write, and the
matching Audit event. Execution-link validation, Chat SDK adapter work, AI and
Agent execution, model or other provider calls, queues, workflows, webhooks,
and other external effects remain outside the callback.

Message attachments remain unaudited root Chat repository writes in every
persistence mode until they own a product-visible audit event. If that changes,
move the attachment row write and audit event into the chat lifecycle
transaction runner and add DB-backed rollback tests.

## First Package Journey

The first package-level test journey should prove:

```text
create chat
add user participant
post user message
post assistant message
record citation
list transcript
verify audit events
```

The first AI-backed journey should prove:

```text
create chat
post user message
start stream
call fake AI through packages/ai
complete stream
commit immutable assistant message
link ai_generation_id
list transcript
verify audit + AI generation + message record
```
