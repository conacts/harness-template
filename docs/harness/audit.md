# Audit Standard

`packages/audit` owns append-only lifecycle history for product-visible work.
It answers who did what, to which resource, in which organization, with what
outcome, and under which request, workflow, or correlation context.

Audit is not event sourcing yet. Product tables remain the source of current
state. Audit events provide durable history, accountability, debugging context,
and future replay/eval visibility.

## Package Boundary

`packages/audit` owns:

- the `audit_event` database table and migration;
- audit event contracts;
- the Effect-backed audit service;
- the Drizzle repository for audit persistence;
- metadata redaction and JSON compatibility checks;
- audit testing helpers.

It does not own product-specific action semantics. Product packages and API
modules choose action names such as `workspace.created`,
`document.parse.completed`, or `ai.operation.failed`.

Do not put audit queries in `packages/db`. `packages/db` owns schema and the DB
client. `packages/audit` owns behavior and persistence queries for audit.

## Event Anatomy

Every audit event should be understandable as:

```text
actor -> action -> resource -> outcome -> metadata -> timeline
```

Use these fields consistently:

- `organizationId`: always required. Audit events are organization-scoped.
- `actor`: who initiated the work. Use `api_key`, `user`, `system`,
  `workflow`, `connector`, or `ai`.
- `action`: stable dotted lifecycle name, such as `workspace.created`.
- `resource`: primary resource the event is about.
- `target`: optional secondary resource the action affected.
- `outcome`: `success`, `failure`, `denied`, or `skipped`.
- `context`: optional request, workflow, correlation, and idempotency ids.
- `metadata`: small redacted JSON-compatible context.

Action names should be boring and durable. Prefer
`<resource>.<verb>` or `<resource>.<phase>.<outcome>` over sentence-like names.

## Emit Rule

Product-visible lifecycle transitions should emit audit events. This includes:

- resource creation, update, deletion, approval, rejection, and export;
- document upload and parse lifecycle;
- AI operation lifecycle;
- evidence attachment and support-state changes;
- connector import lifecycle;
- workflow starts, completions, and meaningful failures.

Emit audit after the authoritative state change succeeds and before downstream
fan-out such as queue publishing. Under the current implementation, audit is
not best-effort: if audit recording fails, the service should fail loudly.

Simple lifecycle transitions may stay fail-loud and non-atomic when the
business impact is acceptable and the local docs state that tradeoff. Do not
paper over audit failures with best-effort writes. When the product write and
audit event describe one inseparable state transition, use the shared
transaction boundary instead.

## Transaction Boundary

`packages/db` owns the shared transaction primitive:

- `runDatabaseTransactionEffect`;
- `runDatabaseTransactionWithEffect`;
- transaction and repository executor types;
- `DatabaseTransactionError`.

The helper only starts a Drizzle transaction, passes the transaction executor to
the caller, commits on success, rolls back on failure, and maps wrapper failures
into a typed database error. It must not know about audit, documents, evidence,
queues, workflows, or product behavior.

Repositories should accept structural query executors when they need to work
inside a transaction. A repository should still perform boring persistence
queries and should not open transactions itself.

Services own lifecycle transactions. A service decides when a product write,
required audit write, and future outbox write must succeed or fail together.

Transactional functions belong to the package that owns the single product
state transition being made authoritative. Keep boring persistence queries in
repository modules. Keep transaction runners in `service/transactions/` next to
the service logic that decides when a transaction is required. Audit, outbox,
and ledger writes follow the owning transition and do not decide ownership.

When a package needs all-or-nothing semantics, use a single transaction boundary
that performs these writes together:

```text
begin transaction
  -> mutate authoritative product tables
  -> insert required audit events
  -> insert outbox rows for downstream fan-out, if needed
commit transaction
```

If the audit insert fails, the product mutation must roll back. Queue publishing,
email delivery, workflow starts, webhook calls, provider API calls, and other
external effects must not happen inside the database transaction. They should be
driven by an outbox row written in the same transaction, then dispatched after
commit by a worker, workflow, queue consumer, or explicit process boundary.

The current reference implementations are:

- `packages/evidence/src/service/transactions/`, used by claim creation,
  citation attachment, and support-status updates. It writes evidence rows and
  records the required evidence audit event in one transaction on the default
  DB-backed path.
- `packages/documents/src/service/transactions/`, used by document creation,
  version creation, and parse-run start, completion, and failure transitions.
  It writes document lifecycle rows, chunks/source spans when completing a
  parse, and records required document audit events in one transaction on the
  default DB-backed path.
- `packages/exports/src/service/transactions/`, used by export creation,
  completion, and failure transitions. It writes the Export lifecycle row and
  required Audit event in one transaction on the default DB-backed path.
  Rendering and Storage provider work stay between short transactions;
  completion-failure cleanup stays on the root repository outside them.
- `packages/ai/src/service/transactions/`, used by generation start,
  completion, and failure transitions. It creates or updates the
  `ai_generations` ledger row and records the required generation audit event in
  one transaction on the default DB-backed path.
- `packages/workspaces/src/service/transactions/`, used by workspace create,
  update, and delete transitions. Its default database runner constructs the
  workspace, audit, and outbox repositories from one transaction executor.
  Queue publishing stays after commit; provider failure leaves durable outbox
  intent retryable.
- `packages/payments/src/service/transactions/`, used by billing customer,
  checkout-session, and subscription-snapshot transitions. It mutates the
  billing row and records the required billing audit event in one transaction on
  the default DB-backed path. Stripe provider calls stay outside the
  transaction.
- `packages/chat/src/service/transactions/`, used by chat, participant,
  message, citation, and stream lifecycle transitions. It mutates the durable
  chat ledger row and records the required chat audit event in one transaction
  on the default DB-backed path. Chat SDK runtime adapters stay outside the
  transaction.
- `packages/agents/src/service/transactions/`, used by agent profile, run,
  step, tool invocation, approval, and artifact lifecycle transitions. It
  mutates durable agent ledger rows and records required agent audit events in
  one transaction on the default DB-backed path. AI SDK runtime adapters and
  product tool execution stay outside the transaction.

Their integration tests prove both the commit case and rollback when required
audit recording fails.

## Action Audit Proof Inventory

Action manifests can attach source paths and test evidence to individual audit
expectations. `pnpm actions:audit:report -- --pretty` joins that metadata across
the root action manifest and reports `rollback-proven`, `unit-only`,
`missing-proof`, or `exception` for every expectation.

The inventory is advisory: missing proof remains visible but does not weaken or
replace the fail-loud audit and transaction contracts in this document. A
`rollback-proven` entry means the owner declares a repository integration test
path for required-audit rollback; it does not let checker code infer transaction
quality from naming alone. `unit-only` records narrower audit observation,
`missing-proof` makes the gap explicit, and `exception` requires a durable
source-owned reason.

Evidence paths are repository-relative and validated against tracked source.
Stale paths or contradictory proof metadata fail report generation so the
inventory cannot claim evidence that no longer exists. Reviewers still inspect
the referenced service, recorder, and test behavior when audit correctness is
load-bearing.

The standard transaction boundary should:

- live in the package that owns the durable behavior, not in `apps/*`;
- use the shared `@repo/db` transaction helper;
- pass the transaction executor into package repositories explicitly;
- keep audit required, typed, and package-local at the service boundary;
- insert future outbox records after required audit events and before commit;
- never keep a transaction open while calling model providers, storage
  providers, payment providers, email providers, or other remote systems;
- expose tests proving product writes roll back when required audit inserts
  fail;
- expose tests proving downstream fan-out is not dispatched when the
  transaction rolls back once outbox/fan-out exists.

Use `docs/harness/transactional-lifecycle-process.md` as the step-by-step
process for applying this standard to another package.

Long-running workflows should be modeled as multiple small transactions rather
than one large transaction. For example:

```text
transaction 1: mark parse run running -> audit document.parse.started -> outbox
external work: parser/model/provider execution
transaction 2: mark parse run completed/failed -> audit terminal event -> outbox
```

That keeps state, audit, and fan-out aligned without holding locks across slow
or unreliable external work.

A generic cross-package outbox remains future work. Workspaces owns its narrow
`workspace.created` outbox because that lifecycle requires durable post-commit
fan-out. Add another package-owned outbox only when its product transition has
the same correctness requirement; do not centralize unrelated intent merely
because the storage shape looks similar.

## Metadata Rules

Audit metadata must be safe to expose in operator tools later. Keep it small,
structured, and redacted.

Allowed metadata examples:

```json
{
  "workspaceSlug": "control-plane",
  "actorEnvironment": "test",
  "chunkCount": 12,
  "modelProfile": "fast-structured"
}
```

Do not store:

- raw prompts;
- raw documents or document chunks;
- provider responses;
- request or response bodies;
- headers;
- cookies;
- API keys or tokens;
- secrets or credentials.

The audit service redacts known sensitive metadata keys and rejects
non-JSON-compatible values such as `Date`, `Map`, `Set`, `undefined`,
functions, symbols, and non-finite numbers. Callers should still avoid sending
sensitive data to audit in the first place.

## Testing Recipe

Use the public `@repo/audit/testing` harness for normal unit tests that need the
real audit service with memory persistence:

```ts
import { assert, it } from "@effect/vitest"
import { buildRecordAuditEventInput, createAuditTestHarness } from "@repo/audit/testing"
import { Effect } from "effect"

it.effect("records redacted audit history", () =>
  Effect.gen(function* () {
    const { auditService } = createAuditTestHarness()
    const recorded = yield* auditService.recordAuditEventEffect(
      buildRecordAuditEventInput({
        metadata: {
          source: "unit-test",
          token: "secret",
        },
      })
    )
    const events = yield* auditService.listAuditEventsEffect({
      limit: 10,
      organizationId: recorded.organizationId,
    })

    assert.strictEqual(recorded.id, "audit_test_1")
    assert.deepStrictEqual(events[0]?.metadataJson, {
      source: "unit-test",
      token: "[REDACTED]",
    })
  })
)
```

`createAuditTestHarness` returns `{ auditService, auditRepository }`. It builds
the real `createAuditService` over `createMemoryAuditEventRepository`, so
normalization, metadata redaction, limits, and typed repository failures stay on
the production code path. The injected testing composition does not load the
Drizzle repository or database schema; the service loads its live default
repository only when an operation runs without an injected repository. Each
harness owns a fresh monotonic
`audit_test_<n>` id sequence. The default service and repository clocks both use
fresh `Date` instances initialized from `auditTestDate`, so mutating a returned
test record cannot change a later event's clock. Callers may override `createId`
and `now` or seed repository `records`.

Keep product-local custom or failing `AuditService` implementations when the
test specifically proves required-audit failure, selective action failure, or
downstream fan-out suppression. Those failures should remain obvious in the
test. Use `createMemoryAuditEventRepository` directly when testing repository
filtering, ordering, or duplicate-key behavior itself. Do not grow the shared
harness into call capture, an assertion DSL, failure swallowing, product
vocabulary, or a generic service abstraction.

## API Module Integration

The package that owns a lifecycle should compose required audit inside its
transaction boundary. A package-backed API adapter should not replace that
transaction-scoped audit dependency. Workspaces is the reference:

```text
createWorkspaceRoutes
  -> createWorkspacesService
    -> database lifecycle transaction
      -> workspace repository
      -> audit service
      -> outbox repository
  -> post-commit WorkspaceQueuePublisherService
```

When an API module records audit events:

- keep audit failures mapped into the module's own typed errors;
- map those typed errors to stable API error codes in `route-errors.ts`;
- keep package-specific audit action names and record helpers in `src/audit/`
  when a package owns the lifecycle;
- test the successful audit write in service unit tests;
- test that audit failure prevents downstream queue/event fan-out;
- use package-local memory repositories for fast tests.

## Current Reference

`packages/workspaces` records workspace lifecycle events through its
package-local lifecycle runner. The default database path commits or rolls back
workspace state, required audit, and outbox intent together. A DB-backed
regression test forces the outbox insert to fail after the audit insert and
proves neither new workspace nor audit event remains. `workspace.created` queue
publishing stays outside the transaction, runs only after commit, and leaves a
failed provider delivery retryable.

`packages/documents` records document lifecycle events directly from the
package service:

- `document.created`
- `document.version.created`
- `document.parse.started`
- `document.parse.completed`
- `document.parse.failed`

The documents API adapter starts a parse run before parser execution and calls
`failParseRunEffect` when parser execution fails. That keeps the audit timeline
and durable parse-run state aligned even when parsing rejects expected input.
Document creation, version creation, parse-run start, completion, and failure
use the package-local transaction runner on the default DB-backed path, so
required document audit failures roll back the matching document lifecycle row
changes and chunk/source-span writes.

`packages/agents` records delegated-work ledger events through its
package-local transaction runner on the default DB-backed path:

- `agent.profile.created`
- `agent.run.started`
- `agent.run.step.recorded`
- `agent.tool.invoked`
- `agent.approval.requested`
- `agent.approval.resolved`
- `agent.artifact.recorded`
- `agent.run.completed`
- `agent.run.failed`
- `agent.run.canceled`

These audit writes are required. Profile creation, run start, terminal run
status changes, step recording, tool invocation recording, approval
request/resolution, and artifact recording commit or roll back with the
matching required audit event. AI SDK runtime loops, model calls, product tool
execution, chat message commits, queues, workflows, storage, and provider SDK
calls stay outside the transaction.

`packages/chat` records durable AI chat lifecycle events through its
package-local lifecycle runner:

- `chat.created`
- `chat.archived`
- `chat.participant.added`
- `chat.message.posted`
- `chat.citation.recorded`
- `chat.stream.started`
- `chat.stream.completed`
- `chat.stream.failed`
- `chat.stream.canceled`

Chat uses the standard `database | direct | custom-transaction` composition
contract. Omitting the option selects `database`: the package-owned runner
constructs Chat and Audit repositories from one transaction executor, so each
ledger transition and required audit event commit or roll back together.
`direct` must be selected explicitly and remains fail-loud but non-atomic. If a
Chat write succeeds and its later Audit write fails, the Chat write remains.
`custom-transaction` requires a root Chat repository resolver and a lifecycle
runner; the caller owns and must prove atomicity, while the runner supplies the
transaction-scoped Chat repository and Audit service.

Direct and custom composition must expose one stable root Chat logical store.
The root and lifecycle repositories do not need to be the same adapter object,
but their views must remain aligned. The callback repository surface is
narrowed to the reads and writes needed by audited Chat transitions. General
transcript reads and unaudited attachment writes use the root Chat repository
in every mode.

Citation recording deliberately has two phases. The service authorizes and
uses the root Chat repository to preflight the Chat, message, and workspace,
then validates the message part index before Documents, Evidence, or Storage
validates the linked owner. The lifecycle callback repeats authoritative Chat,
message, and workspace checks and message part-index validation before writing
the citation and required Audit event. Execution link validation, Chat SDK
adapters, AI and agent work, model or other provider calls, queues, workflows,
and webhooks stay outside lifecycle callbacks.

`packages/evidence` is the first reference for transaction-aware audit writes.
Claim creation, citation attachment, and support-status updates each run the
evidence row writes and required evidence audit event in one short transaction
on the default or explicit `database` path. Explicit `direct` composition is
fail-loud/non-atomic, so an Evidence write completed before required Audit
fails may remain. Explicit `custom-transaction` composition delegates atomicity
to the caller's runner and requires an aligned root Evidence repository view.
AI generation owner validation remains outside Evidence lifecycle callbacks;
the Documents citation-source projection stays inside citation callbacks
through the transaction-scoped Evidence repository. DB-backed integration tests
prove Evidence row changes roll back when required audit recording fails.

`packages/exports` records `export.created`, `export.completed`, and
`export.failed` through its package-local lifecycle runner. The default or
explicit `database` path commits or rolls back each Export transition with its
required Audit event. Explicit `direct` composition remains fail-loud but
non-atomic, so an Export row or completed Storage link written before Audit
fails may remain. Explicit `custom-transaction` composition delegates atomicity
to the caller's runner and requires a root Export repository view aligned with
the same logical store for authorization, reads, and cleanup.

Export lifecycle callbacks expose only required Audit plus the repository
operations needed for create, read, complete, fail, and workspace ownership.
Rendering and Storage provider operations never enter them. The Drizzle
completion update may embed Storage's pure SQL eligibility predicate on the
active transaction executor; that is a race-free database condition, not
provider work. If completion fails after upload, cleanup-request persistence and
Storage deletion run from the root repository outside the lifecycle callback
and remain fail-loud/non-atomic.

`packages/ai` applies the transaction runner shape to generation lifecycle
state transitions. Model provider calls and output validation stay outside the
transaction; only `ai_generations` row changes and required audit events are
grouped together.

`packages/payments` applies the transaction runner shape to billing lifecycle
state transitions. Stripe SDK calls and webhook verification stay outside the
transaction; only billing row changes and required audit events are grouped
together.

`packages/audit` is now the first kernel package with a real DB-backed service.
Use its structure as the package-level reference for future behavior packages
that own state, redaction, and cross-module integration.
