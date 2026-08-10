# Agents Package Design

`packages/agents` should own durable delegated work. It should support both
interactive assistant turns and headless background work.

## Purpose

An agent is an execution identity with a bounded objective, policy, steps, and
artifacts.

Agents may:

- respond in a chat;
- run from cron or workflow triggers;
- call model operations through `packages/ai`;
- invoke registered product tools;
- request approval;
- write artifacts;
- summarize work back into a chat.

Agents should not call arbitrary services without a registered tool
boundary. The package should make allowed work explicit and inspectable.

Every durable agent record should be scoped to an organization. Workspace scope
is optional, but when present it must be enforced consistently by service-level
authorization checks. Do not add agent reads or writes that can cross
organization boundaries.

## Interactive Versus Headless

Interactive assistant turn:

```text
user message
  -> chat message
  -> agent run starts
  -> agent step records model/tool work
  -> AI generation row records provider execution
  -> assistant message committed
  -> agent run completes
```

Headless background work:

```text
cron/workflow/api trigger
  -> agent run starts without chat
  -> agent steps and tool invocations run
  -> artifacts are recorded
  -> optional chat summary is posted later
```

Every AI/tool-backed assistant turn should have an execution ledger, preferably
an `agent_run`. The first chat implementation may create assistant messages
without agents while the agent package is being built, but the intended final
model is one execution ledger for assistant behavior that uses models, tools,
approvals, or delegated work.

## Initial Tables

Suggested tables:

```text
agent_profile
agent_run
agent_permission_snapshot
agent_run_step
agent_tool_invocation
agent_approval_request
agent_artifact
```

Every table should include `organization_id` unless it is a pure static lookup.
Child tables should either include `organization_id` directly or be protected by
service logic that verifies ownership through the parent run before every
operation. Prefer explicit organization ids on durable child rows because they
simplify cleanup, audits, and debugging.

Any caller-supplied `aiGenerationId` on a run step or tool invocation must be
verified by the AI-owned generation reader against the authorized run's
organization and exact nullable workspace before the lifecycle transaction.
This includes tool invocations created while requesting approval. Missing,
foreign, sibling-workspace, and mixed-null targets are indistinguishable to the
caller, and rejection must create no Agent row or audit event.

## agent_profile

Reusable agent template.

Suggested fields:

```text
id
organization_id nullable
name
slug
description nullable
default_model_profile
instructions_version
status: active | archived
created_at
updated_at
```

Profiles should be reusable across runs. Product packages can define product
specific profiles later, but the template should keep the primitive generic.

## agent_run

Concrete execution.

Suggested fields:

```text
id
organization_id
workspace_id nullable
agent_profile_id nullable
chat_id nullable
trigger_message_id nullable
objective
status: pending | running | waiting_for_approval | completed | failed | canceled
initiating_actor_type
initiating_actor_id
model_profile
allowed_tools_json
budget_json
created_at
started_at nullable
completed_at nullable
failed_at nullable
error_code nullable
error_message nullable
```

The run should snapshot important policy. Do not depend only on current user or
profile state to explain what the agent was allowed to do historically.

## Permissions And Tools

Each run should snapshot:

- initiating actor;
- organization id;
- workspace id;
- delegated permissions;
- allowed tool ids;
- approval requirements;
- budget or time limits.

Allowed tool ids should be explicit:

```ts
allowedTools: [
  "sec1.questionnaire.import",
  "sec1.answer.generate",
  "sec1.review.assign",
]
```

Dangerous tools should require approval or be unavailable to the agent:

```ts
[
  "sec1.answer.approve",
  "sec1.response.send_to_customer",
]
```

Agents should consume registered tools from `packages/tools` rather than calling
arbitrary services directly.

The service should treat `packages/tools` descriptors as the source of truth for
the durable tool id, AI SDK tool name, permission metadata, strictness, and
approval requirement. A run can invoke a tool only when the tool id is present in
the run's allowed-tool snapshot and every descriptor permission is present in
the run permission snapshot. Permission snapshot entries use the canonical
`resource:permission` format, for example `documents:parse` or
`billing:charge`.

Static and dynamic approval policy is evaluated from the registered definition
against schema-validated input and the authorized run context. A caller may
request stricter approval, but cannot disable registry-required approval. The
registry returns a prepared execution that reuses the validated input so schema
transformations are not applied again before the product effect runs. When a
runtime adapter evaluates dynamic approval before execution, it persists both
the pending no-approval decision and the waiting approval-required decision.
Execution reuses that durable result instead of recomputing a stateful or
message-sensitive policy. Generic ledger callers cannot establish a dynamic
pending approval decision; the reusable decision must come from the internal
registered-policy evaluation path. The durable decision is bound to a hash of
both the raw request and the schema-prepared semantic input, so a stateful or
nondeterministic transform cannot authorize one value and execute another.

Minimum tool boundary:

```ts
type RegisteredAgentTool = {
  readonly id: string
  readonly toolName: string
  readonly inputSchema: unknown
  readonly outputSchema: unknown
  readonly requiredPermissions: readonly {
    readonly permissions: readonly string[]
    readonly resource: string
  }[]
  readonly needsApproval: boolean | "dynamic"
  readonly strict: boolean
  readonly executeEffect: unknown
  readonly prepareExecutionEffect: unknown
}
```

Tool invocations should record the durable tool id, AI SDK tool name, AI SDK
`toolCallId`, approval state, input hash, output hash, and sanitized error
summary. `toolCallId` is the runtime resume key: a paused approval request and
the later approved execution must update the same durable invocation row. Do not
store raw documents, secrets, cookies, or provider bodies in tool invocation
rows by default. Inputs and outputs that must be retained should live behind
their owning package or storage adapter and be referenced by id or hash.

## Service Surface

Initial service methods:

```ts
createAgentProfileEffect
startAgentRunEffect
getAgentRunEffect
listAgentRunsPageEffect
listAgentRunsEffect
recordAgentStepEffect
recordAgentToolInvocationEffect
requestAgentApprovalEffect
requestAgentToolApprovalEffect
resolveAgentApprovalEffect
recordAgentArtifactEffect
completeAgentRunEffect
failAgentRunEffect
cancelAgentRunEffect
```

Agent run listing is a live view with owner-local cursor pagination.
`listAgentRunsPageEffect` returns `runs`, a truthful filtered `total`, and an
opaque `nextCursor`; null is the only completion signal.
`listAgentRunsEffect` is the array-only compatibility wrapper. Continuation is
ordered by `(createdAt DESC, id DESC)`, so rows inserted ahead of a cursor stay
out of that traversal and appear on a fresh traversal. Cursors remain subject
to the same organization, workspace, and access checks as an initial request;
they never act as authorization.

This is the first pagination pilot. Keep its codec and keyset contract in
`packages/agents` until a second owner such as nested document chunks proves
which scope and filter-normalization behavior is actually reusable.

AI SDK runtime helpers should live under `packages/agents/src/sdk/`, not inside
the core service. The current v7 adapter wraps `WorkflowAgent`, builds
serializable runtime/tool context, converts transcripts into model messages, and
records model-step and tool-execution callbacks as append-only run steps. The
durable run ledger should remain ours.

The package export boundary should preserve that split:

- import `@repo/agents` for profiles, runs, steps, approvals, artifacts,
  repositories, service creation, and typed domain errors;
- import `@repo/agents/sdk` only from runtime hosts that intentionally need the
  AI SDK v7 `WorkflowAgent` adapter;
- do not re-export AI SDK runtime helpers from the package root.

SDK callbacks are translation points, not business logic. They should turn AI
SDK step and tool events into durable run steps, tool invocations, approval
requests, and sanitized error summaries. They should not decide product meaning
or mutate product state directly.

## Audit Events

Minimum lifecycle events:

```text
agent.profile.created
agent.run.started
agent.run.step.recorded
agent.tool.invoked
agent.approval.requested
agent.approval.resolved
agent.artifact.recorded
agent.run.completed
agent.run.failed
agent.run.canceled
```

Run lifecycle audit failures should fail loudly.

Agent lifecycle persistence has three explicit modes. Omitting
`persistenceMode` selects `database`: the package constructs Agents and Audit
repositories from the same transaction executor, so profile creation, run start
and terminal status changes, step recording, tool invocation recording, approval
request/resolution, and artifact recording commit or roll back with required
Audit. `direct` is explicit, fail-loud, and non-atomic; an Agents write can
remain after a later Audit failure. `custom-transaction` requires a root
`getRepository` resolver and a caller-supplied lifecycle runner. The runner
supplies callback-scoped Agents and Audit dependencies, and the caller owns and
must prove any atomicity claim.

Direct and custom root resolvers must expose one stable logical Agents store.
The root and callback repositories need not be the same adapter object, but
their views must remain aligned because linked-input and owner preflight can
read Agents state before the callback repeats authoritative checks.

Keep owner and external execution outside every lifecycle callback. Resolve
registered-Tool descriptors; validate caller-supplied AI generation, Chat, and
artifact links through their owner boundaries; and finish AI SDK
`WorkflowAgent` loops, model calls, product-tool execution, chat message commits,
Storage operations, workflow starts, queues, and provider calls before or after
the callback. Inside the callback, repeat authoritative Agents scope, access,
status, permission, and relationship checks; mutate only the owning Agents
ledger rows; and record required Audit. Already-resolved descriptor and
link metadata may be captured for local policy checks, but Tools services, owner
readers, runtime adapters, and providers must not run there.
Configured approval-identity and tool-invocation ID factories are the only
additional local lifecycle resources. The service invokes them only after
authoritative checks establish that a new row will be created, preserving
identity sequences across rejected requests and idempotent replays.

## AI SDK Relationship

The AI SDK v7 `WorkflowAgent` is a useful execution engine for background and
workflow-backed agent loops. It should not be the domain model itself.

The template should wrap agent execution so it can record:

- durable run status;
- steps;
- tool inputs and outputs;
- approval state;
- AI generation ids;
- chat message ids;
- audit events.

For browser chat routes, use the AI SDK UI message stream protocol when an agent
owns the response. Commit the assistant message to `packages/chat` only after the
stream completes and validation succeeds.

Approval-required tools need explicit coordination between AI SDK approval
parts and the agent approval ledger. The loop is:

```mermaid
sequenceDiagram
  participant SDK as "AI SDK WorkflowAgent"
  participant Agents as "packages/agents"
  participant Tools as "packages/tools"

  SDK->>Agents: needsApproval(toolCallId, input)
  Agents->>Agents: create waiting tool invocation
  Agents->>Agents: create approval request
  SDK-->>SDK: emit tool-approval-request
  Agents->>Agents: resolve approval
  SDK->>Agents: resume with tool-approval-response
  SDK->>Tools: execute approved tool
  Tools-->>SDK: tool output or error
  SDK->>Agents: record completed/failed invocation and run steps
```

Keep this coordination inside `packages/agents/src/sdk/`. Generic tool
execution helpers should stay unaware of product approval state.

## Local References

Use `.repos/ai-sdk` as the local source reference for Vercel AI SDK runtime
behavior before changing agent loop, tool, streaming, or WorkflowAgent adapters.

Use `.repos/pi` as a reference for harness-oriented ideas: session trees,
compaction, steering and follow-up queues, tool event ledgers, prompt templates,
skills, and pluggable execution environments. Pi should not become a runtime
dependency for this template unless a separate package-specific design document
justifies that decision.
