# Agents Package Design

`packages/agents` should own durable delegated work. It should support both
interactive assistant turns and headless background work.

## Purpose

An agent is an execution identity with a bounded objective, policy, steps, and
artifacts.

Agents may:

- respond in a conversation;
- run from cron or workflow triggers;
- call model operations through `packages/ai`;
- invoke registered product actions;
- request approval;
- write artifacts;
- summarize work back into a conversation.

Agents should not call arbitrary services without a registered action/tool
boundary. The package should make allowed work explicit and inspectable.

Every durable agent record should be scoped to an organization. Workspace scope
is optional, but when present it must be enforced consistently by service-level
authorization checks. Do not add agent reads or writes that can cross
organization boundaries.

## Interactive Versus Headless

Interactive assistant turn:

```text
user message
  -> conversation message
  -> agent run starts
  -> agent step records model/tool work
  -> AI generation row records provider execution
  -> assistant message committed
  -> agent run completes
```

Headless background work:

```text
cron/workflow/api trigger
  -> agent run starts without conversation
  -> agent steps and action invocations run
  -> artifacts are recorded
  -> optional conversation summary is posted later
```

Every AI/tool-backed assistant turn should have an execution ledger, preferably
an `agent_run`. The first chat implementation may create assistant messages
without agents while the agent package is being built, but the intended final
model is one execution ledger for assistant behavior that uses models, tools,
actions, approvals, or delegated work.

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
conversation_id nullable
trigger_message_id nullable
objective
status: pending | running | waiting_for_approval | completed | failed | canceled
initiating_actor_type
initiating_actor_id
model_profile
allowed_actions_json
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

## Permissions And Actions

Each run should snapshot:

- initiating actor;
- organization id;
- workspace id;
- delegated permissions;
- allowed action ids;
- approval requirements;
- budget or time limits.

Allowed action ids should be explicit:

```ts
allowedActions: [
  "sec1.questionnaire.import",
  "sec1.answer.generate",
  "sec1.review.assign",
]
```

Dangerous actions should require approval or be unavailable to the agent:

```ts
[
  "sec1.answer.approve",
  "sec1.response.send_to_customer",
]
```

Do not create the full `packages/actions` until the action shape is clearer.
Agents v1 should still use a minimal registered tool/action boundary for tests
so the package does not grow around arbitrary service calls.

Minimum test boundary:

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

The future action registry can refine this into a real package.

Action invocations should record the durable action id, approval state, input
hash, output hash, and sanitized error summary. Do not store raw documents,
secrets, cookies, or provider bodies in action invocation rows by default.
Inputs and outputs that must be retained should live behind their owning package
or storage adapter and be referenced by id or hash.

## Service Surface

Initial service methods:

```ts
createAgentProfileEffect
startAgentRunEffect
getAgentRunEffect
listAgentRunsEffect
recordAgentStepEffect
recordToolInvocationEffect
requestAgentApprovalEffect
resolveAgentApprovalEffect
recordAgentArtifactEffect
completeAgentRunEffect
failAgentRunEffect
cancelAgentRunEffect
```

Later service methods can wrap AI SDK `ToolLoopAgent` for full agent loops, but
the durable run ledger should remain ours.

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

## AI SDK Relationship

The AI SDK `ToolLoopAgent` is a useful execution engine. It should not be the
domain model itself.

The template should wrap agent execution so it can record:

- durable run status;
- steps;
- tool/action inputs and outputs;
- approval state;
- AI generation ids;
- conversation message ids;
- audit events.

For browser chat routes, `createAgentUIStreamResponse` or
`createAgentUIStream` should be considered when an agent owns the response.
