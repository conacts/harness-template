# @repo/agents

Durable delegated-work primitives for the harness template.

This package owns agent profiles, agent runs, permission
snapshots, run steps, tool invocation ledgers, approval requests, and artifacts.
It should make delegated AI/system work explicit, inspectable, tenant-scoped,
and auditable.

## Scope

This package should own:

- reusable agent profiles;
- durable agent runs;
- permission and tool policy snapshots;
- run steps;
- tool invocation records;
- approval request records;
- artifacts produced by agent work;
- package-local audit actions for required run lifecycle writes;
- package-specific typed errors;
- Effect-backed service behavior;
- reusable test builders and factories under `src/testing/`.

This package should not own HTTP routes, CLI commands, app process wiring,
durable chat messages, low-level model provider execution, product-specific
tool implementation, product prompt text, or arbitrary product state mutation.

When agent work needs a model, compose with `@repo/ai`. When agent work needs a
transcript, compose with `@repo/chat`. When agent work needs product capability,
invoke registered tool descriptors from `@repo/tools`.

## Service Surface

Use `createAgentsService` for core package behavior. The service is the durable
ledger and policy boundary; AI SDK runtime adapters live under `src/sdk/` so
provider-loop mechanics do not leak into repository or service methods.
Import runtime adapters explicitly from `@repo/agents/sdk`; the package root is
reserved for the durable ledger, repository, audit actions, and typed errors.

Current service methods:

- `createAgentProfileEffect`
- `startAgentRunEffect`
- `getAgentRunEffect`
- `listAgentRunsEffect`
- `recordAgentStepEffect`
- `recordAgentToolInvocationEffect`
- `recordAgentArtifactEffect`
- `requestAgentApprovalEffect`
- `resolveAgentApprovalEffect`
- `completeAgentRunEffect`
- `failAgentRunEffect`
- `cancelAgentRunEffect`

Keep expected failures in `src/errors.ts`, and prefer package-specific error
wrappers when downstream providers, audit, queues, or repositories fail.

The service receives explicit organization context on every method. Run-owned
children are written through the run scope, terminal runs are append-closed, and
approval/tool transitions are recorded as durable state changes.

## Source Layout

- `src/service/factory.ts` wires the public service methods.
- `src/service/types.ts` owns public service input and option types.
- `src/service/records.ts` owns run/profile/tool/approval record lookups.
- `src/service/links.ts` owns chat chat/message/stream link checks.
- `src/service/artifact-links.ts` owns the structural owner-reader port for
  resolvable artifact links. The default is fail-closed for declared resource
  types; application composition supplies Documents, Storage, and Exports
  readers, while unknown types remain descriptive.
- `src/service/resource-links.ts` exposes the narrow organization/workspace
  target reader used by export composition for Agent runs and artifacts; it
  does not expose run or artifact payload data.
- `src/service/tool-policy.ts` owns registered tool descriptor enforcement,
  permissions, approval policy, hashing, and error sanitization.
- `src/service/status.ts` owns status transitions, timestamp normalization, and
  run update helpers.
- `src/service/scope.ts` owns organization/workspace context checks.
- `src/service/transactions/` owns short database transaction runners for
  lifecycle writes that must commit or roll back with required audit events.
- `src/sdk/ai-sdk/` owns the AI SDK v7 `WorkflowAgent` adapter, serializable
  runtime context helpers, tool context helpers, transcript-to-model-message
  conversion, and append-only model-step callbacks.
- `src/repository/types.ts`, `src/repository/drizzle.ts`, and
  `src/repository/default.ts` keep the repository contract, Drizzle adapter, and
  default DB loader separate.

Tool invocations are descriptor-driven. `recordAgentToolInvocationEffect`
resolves the durable tool id through `@repo/tools`, writes the descriptor's AI
SDK-safe tool name, verifies a provided tool name when a runtime adapter has
one, requires the id to appear in the run's allowed-tool snapshot, compares
descriptor permissions against the run permission snapshot, and enforces
descriptor approval metadata before writing the invocation row. Raw tool inputs
and outputs are not stored by default; callers may pass raw values for
deterministic hashing and separately pass redacted JSON when a retained summary
is safe. Failed tool summaries are sanitized before persistence.

Required audit writes fail loudly. The package emits package-local actions such
as `agent.run.started`, `agent.tool.invoked`, `agent.approval.requested`,
`agent.approval.resolved`, `agent.run.completed`, `agent.run.failed`, and
`agent.run.canceled` after the corresponding authoritative ledger write.

On the default DB-backed service path, audited ledger transitions use
`src/service/transactions/` so the product rows and required audit event commit
or roll back together:

- profile creation;
- run start, completion, failure, and cancellation;
- run step recording;
- tool invocation recording;
- approval request and resolution;
- artifact recording.

Artifact owner validation runs after the enclosing run/action checks and before
the short artifact/audit transaction. Missing, foreign-organization, and
sibling-workspace targets share the non-disclosing
`AgentsArtifactLinkNotFoundError`; owner-reader or composition failures use
`AgentsArtifactLinkValidationError`. The API adapter exposes stable
`AGENT_ARTIFACT_LINK_NOT_FOUND` and
`AGENT_ARTIFACT_LINK_VALIDATION_FAILED` codes without returning owner details.

The direct runner is used only for injected repositories or custom audit
services in tests. Runtime work stays outside these transactions: AI SDK agent
loops, model calls, tool execution, chat message commits, storage operations,
queue publishing, and provider SDK calls must finish before or after a short
ledger transaction.

## Transaction Matrix

| Transition | Service Method | Mode | Atomic Writes | External Work |
|---|---|---|---|---|
| Create profile | `createAgentProfileEffect` | transactional | `agent_profile`, `audit_event` | none |
| Start run | `startAgentRunEffect` | transactional | `agent_run`, `agent_permission_snapshot`, `audit_event` | none |
| Record step | `recordAgentStepEffect` | transactional | `agent_run_step`, `audit_event` | model/tool work before step commit |
| Record tool invocation | `recordAgentToolInvocationEffect` | transactional | `agent_tool_invocation`, `audit_event` | product tool execution before result commit |
| Request tool approval | `requestAgentToolApprovalEffect` | transactional | `agent_tool_invocation`, `agent_approval_request`, `audit_event` | AI SDK approval interruption before commit |
| Request approval | `requestAgentApprovalEffect` | transactional | `agent_approval_request`, `audit_event` | none |
| Resolve approval | `resolveAgentApprovalEffect` | transactional | `agent_approval_request`, `audit_event` | human decision before resolution commit |
| Record artifact | `recordAgentArtifactEffect` | transactional | `agent_artifact`, `audit_event` | storage/provider work before artifact commit |
| Complete run | `completeAgentRunEffect` | transactional | `agent_run`, `audit_event` | agent loop before terminal commit |
| Fail run | `failAgentRunEffect` | transactional | `agent_run`, `audit_event` | failure captured before terminal commit |
| Cancel run | `cancelAgentRunEffect` | transactional | `agent_run`, `audit_event` | cancellation request before terminal commit |
| Read runs | `getAgentRunEffect`, `listAgentRunsEffect` | read-only | none | none |

## Runtime Direction

The durable ledger belongs here. The model/tool loop is exposed through the
Vercel AI SDK v7 adapter in `src/sdk/ai-sdk/`:

- `createAgentWorkflowRuntimeContext` builds serializable runtime context for a
  run.
- `createAgentToolsContext` builds per-tool context keyed by AI SDK tool name.
- `createAgentAiSdkTool` wraps `@repo/tools` descriptors as AI SDK tools while
  recording durable tool invocation outcomes keyed by AI SDK `toolCallId`.
- `createAgentWorkflowAgent` and `streamAgentWorkflowEffect` isolate
  `@ai-sdk/workflow` usage at the runtime boundary.
- `createAgentWorkflowCallbacks` records model-step lifecycle events as
  append-only run steps and records tool execution callbacks as durable
  tool-call/tool-result steps.
- `createAgentToolApprovalResponseMessage` creates the AI SDK approval response
  tool message needed to resume an approved or denied tool call.

Approval-required tool calls use the existing approval ledger. The adapter
records a waiting invocation and approval request from `needsApproval`, the
service resolves the approval, then the AI SDK resume message executes or denies
the same durable `toolCallId`.

Pi is available as a local reference at `.repos/pi` for harness/session ideas
such as compaction, steering, follow-up queues, session trees, and tool event
shape. Do not import Pi into this package without a separate design decision.
