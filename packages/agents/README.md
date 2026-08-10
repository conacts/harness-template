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
- `listAgentRunsPageEffect`
- `getAgentResourceLinkTargetEffect`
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

### Agent run collection pages

`listAgentRunsPageEffect` is the canonical bounded collection operation.
`listAgentRunsEffect` remains as an array-only compatibility wrapper over that
operation. The page response contains `runs`, a truthful count of every row
matching the filters in `total`, and an opaque `nextCursor`. A null
`nextCursor` is the only end-of-collection signal.

The package owns the cursor codec, query binding, and repository keyset. Pages
use `(createdAt DESC, id DESC)`, fetch `limit + 1`, and continue strictly after
the last returned row. Cursors are versioned, URL-safe, and bound to the
organization, exact nullable workspace mode, status filter, and sort contract;
page size is deliberately not bound so callers can change it while continuing.
Malformed, changed-version, tampered, or mismatched-query cursors fail with
`AgentsInvalidCursorError` and never disclose decoded payloads. Cursor payloads
are authenticated with an HMAC key; a public digest is not treated as tamper
protection. Hosted runtimes inject a stable key. Provider-free default
construction creates a private service-local key so the default collection
path remains usable, while an explicitly configured key shorter than 32
characters fails during service construction. A cursor is a
continuation token, not an authorization credential: access and organization
or workspace checks run independently on every request.

Rows inserted ahead of an existing cursor do not disturb that traversal. A new
traversal is required to see them. Consumers that drain pages must impose a
page bound and reject repeated cursor tokens.

Keep this implementation owner-local while it is the first pagination pilot:

- `src/service/run-page-cursor.ts` owns the public continuation contract;
- `src/repository/types.ts` owns the storage-facing anchor;
- memory and Drizzle repositories implement the same `limit + 1` keyset and
  truthful-count behavior;
- the API, generated client, CLI, and journeys only pass and expose the opaque
  cursor.

Do not extract a generic pagination package after this single slice. The second
pilot should be a nested-scope collection such as document chunks so extraction
is informed by parent-resource scope, owner-specific filter normalization, and
another independent Drizzle consumer.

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
- `src/service/run-target-reader.ts` exports `createAgentRunTargetReader`, which
  translates the Agents resource-link method to the smaller Agent-run target
  port used by Chat and other consumers without creating a reverse package
  dependency.
- `src/service/tool-policy.ts` owns registered tool descriptor enforcement,
  permissions, approval policy, hashing, and error sanitization.
- `src/service/status.ts` owns status transitions, timestamp normalization, and
  run update helpers.
- `src/service/run-page-cursor.ts` owns the versioned, query-bound agent-run
  continuation token.
- `src/service/scope.ts` owns organization/workspace context checks.
- `src/service/transactions/` owns the database, direct, and caller-supplied
  transaction runners for audited lifecycle writes.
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

`executeAgentToolEffect` is the provider-neutral execution kernel for callers
that need the complete invocation protocol. It preflights policy, persists the
pending invocation, atomically claims that invocation as `running`, executes
the registry-owned typed product tool outside the lifecycle transaction, and
updates the same `toolCallId` to `completed` or `failed`. Product authorization
uses the run actor and permission snapshot, narrowed to the registered tool's
declared product action ids; caller-provided actor and permission grants never
reach the product tool. Success returns both the typed product output and
terminal invocation record.
Product failures and ledger failures remain distinct typed errors; when product
execution and failed-state persistence both fail, the ledger error preserves
both diagnostic causes without writing either cause payload as raw tool data.

The kernel hashes every raw input and output field through the existing
invocation service but persists only caller-supplied redacted summaries or a
presence-only default.
An invocation left in `waiting_for_approval` never executes. After the existing
approval contract moves that same invocation back to `pending`, a caller may
resume the same `toolCallId`; the kernel verifies the full approval-bound input
digest and owns the atomic `pending -> running` claim. Runtime adapters that
evaluate registered dynamic approval before execution persist both outcomes:
`false` as a pending invocation and `true` through the waiting approval
contract. The kernel reuses that durable decision instead of evaluating a
stateful policy a second time. The public ledger-recording method cannot create
a dynamic pending invocation from a caller-selected approval decision; only the
internal registered-policy path can establish that reusable state. A `running`
invocation requires reconciliation rather than automatic replay, preventing a
failed completion write or concurrent request from repeating product work. The
kernel does not create steps, artifacts, approval decisions, terminal run state, or
product lifecycle audit; those remain explicit in their owning callers and
product services.

Required audit writes fail loudly. The package emits package-local actions such
as `agent.run.started`, `agent.tool.invoked`, `agent.approval.requested`,
`agent.approval.resolved`, `agent.run.completed`, `agent.run.failed`, and
`agent.run.canceled` after the corresponding authoritative ledger write.

Audited ledger transitions use the lifecycle runner:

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

## Persistence Composition

`createAgentsService` uses the standard three persistence modes:

| `persistenceMode` | Construction | Guarantee |
|---|---|---|
| omitted or `database` | Agents and Audit repositories are created from the same database transaction executor. Repository, Audit, and custom-runner overrides are rejected. | An Agents lifecycle change and its required Audit event commit or roll back together. |
| `direct` | The caller deliberately composes a root Agents repository and/or Audit service without opening a lifecycle transaction. | Fail-loud but non-atomic. An Agents write can remain when a later required Audit write fails. |
| `custom-transaction` | The caller supplies `getRepository` plus `runLifecycleTransactionEffect`; the runner supplies its callback-scoped Agents repository and Audit service. | Caller-owned. It is atomic only when the supplied runner makes every participating write join the same transaction or equivalent unit. |

Common options such as clocks, id factories, Tools, and link validators do not
change the persistence mode. Invalid untyped combinations fail during service
construction instead of silently downgrading rollback behavior.

Direct and custom composition must expose one stable logical Agents store from
the root `getRepository` resolver. The root and lifecycle callback repositories
may be different adapter objects, but their views must stay aligned. This is
required because linked-input preflight and other root reads can happen before a
lifecycle callback repeats the authoritative Agents checks and writes.

## Lifecycle Boundary

Every mode uses the same short lifecycle callback boundary. Before entering the
callback, the service must complete input normalization, root Agents preflight
needed to scope an owner check, registered-Tool descriptor lookup, AI generation
owner validation, Chat and artifact link-owner validation, and any AI SDK,
model, product-tool, Chat, Storage, queue, workflow, or provider work.

Inside the callback, code may repeat authoritative Agents organization,
workspace, access, status, permission-snapshot, and relationship checks; create
or update the owning Agents ledger rows; and record the required Audit event.
The callback must not call Tools services, owner readers, AI SDK
runtimes, product tools, or provider services. Captured, already-validated
descriptors and link scope may be used for local policy and row construction.
The service injects its configured approval-identity and tool-invocation ID
factories as narrowly allowlisted local lifecycle resources. They run only
after authoritative checks confirm that a new ledger row is required, so
rejected requests and idempotent replays do not consume identities.

Only `database` guarantees atomicity here. A custom runner has the guarantee its
caller proves, while `direct` deliberately retains ordered, non-atomic
state-then-Audit behavior.

## Transaction Matrix

The callback contents are invariant across modes; the guarantee comes from the
selected runner as described above.

| Transition | Service Method | Lifecycle Callback | Work Before/After the Callback |
|---|---|---|---|
| Create profile | `createAgentProfileEffect` | Agents access check, `agent_profile`, required profile Audit event | input normalization |
| Start run | `startAgentRunEffect` | authoritative profile/access/permission checks, `agent_run`, `agent_permission_snapshot`, required run Audit event | registered-Tool descriptor and Chat link-owner preflight |
| Record step | `recordAgentStepEffect` | authoritative run/access/child-link checks, `agent_run_step`, required step Audit event | model/tool execution and AI generation owner validation |
| Record tool invocation | `recordAgentToolInvocationEffect` | authoritative run/snapshot/invocation checks, `agent_tool_invocation`, required tool Audit event | Tool descriptor lookup, AI generation owner validation, and product-tool execution |
| Request tool approval | `requestAgentToolApprovalEffect` | authoritative run/snapshot/invocation/approval checks, changed invocation/approval/run rows, required tool and approval Audit events | Tool descriptor lookup, AI generation owner validation, and AI SDK interruption |
| Request approval | `requestAgentApprovalEffect` | authoritative run/invocation/access checks, `agent_approval_request`, related invocation/run status, required approval Audit event | input normalization |
| Resolve approval | `resolveAgentApprovalEffect` | authoritative approval/run/access checks, approval/invocation/run status, required approval Audit event | human decision |
| Record artifact | `recordAgentArtifactEffect` | authoritative run/access checks, `agent_artifact`, required artifact Audit event | Chat/artifact owner validation and Storage/provider work |
| Complete run | `completeAgentRunEffect` | authoritative run/access check, terminal `agent_run` update, required completion Audit event | agent loop |
| Fail run | `failAgentRunEffect` | authoritative run/access check, terminal `agent_run` update, required failure Audit event | failure capture |
| Cancel run | `cancelAgentRunEffect` | authoritative run/access check, terminal `agent_run` update, required cancellation Audit event | cancellation request |
| Root reads and preflight | read, resource-link, sequence, and tool-preflight methods | none | root Agents repository and owner/Tool readers |

## Runtime Direction

The durable ledger belongs here. The model/tool loop is exposed through the
Vercel AI SDK v7 adapter in `src/sdk/ai-sdk/`:

- `createAgentWorkflowRuntimeContext` builds serializable runtime context for a
  run.
- `createAgentToolsContext` builds per-tool context keyed by AI SDK tool name.
- `createAgentAiSdkTool` wraps `@repo/tools` descriptors as AI SDK tools while
  delegating execution to the provider-neutral kernel and translating only AI
  SDK context and errors. Durable outcomes stay keyed by AI SDK `toolCallId`.
- `createAgentWorkflowAgent` and `streamAgentWorkflowEffect` isolate
  `@ai-sdk/workflow` usage at the runtime boundary.
- `createAgentWorkflowCallbacks` records model-step lifecycle events as
  append-only run steps and records tool execution callbacks as durable
  tool-call/tool-result steps. The callbacks observe and link the invocation
  created by the approval/execution kernel; they never claim or complete it.
- `createAgentToolApprovalResponseMessage` creates the AI SDK approval response
  tool message needed to resume an approved or denied tool call.

The adapter evaluates approval from the registered tool against the authorized
run context. A no-approval decision records the pending invocation before
immediate execution; an approval-required decision records a waiting invocation
and approval request. The service resolves approval, then the AI SDK resume
message executes or denies the same durable `toolCallId`. Either path reuses the
durable registry-owned decision during execution.
`@ai-sdk/workflow` 1.0 still consumes AI SDK's deprecated per-tool hook, so
that assignment is isolated in `workflow-tool-approval-compat.ts`; the general
`@repo/tools` adapter uses AI SDK v7's generation-level `toolApproval` policy.

Pi is available as a local reference at `.repos/pi` for harness/session ideas
such as compaction, steering, follow-up queues, session trees, and tool event
shape. Do not import Pi into this package without a separate design decision.
