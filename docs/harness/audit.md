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

This creates one known limitation until we add a transaction standard across
domain repositories and audit repositories: a primary state change may persist
before audit recording fails. Do not paper over that with best-effort audit
writes. Prefer adding a transaction-aware repository boundary for workflows
that require all-or-nothing semantics.

## Transaction And Outbox Decision

The current audit contract is fail-loud but not atomic across product writes and
audit writes. That is acceptable for the present package surface because audit
failures are visible, typed, and tested. It is not the final standard for
high-value lifecycle transitions.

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

Do not implement package-local transaction patterns one package at a time. The
first package that truly needs atomic product-write plus audit-write behavior
should introduce the shared transaction boundary and outbox shape, then migrate
other packages deliberately.

The standard transaction boundary should:

- live in the package that owns the durable behavior, not in `apps/*`;
- accept a transaction-capable repository context explicitly;
- keep audit required, typed, and package-local at the service boundary;
- insert outbox records after required audit events and before commit;
- never keep a transaction open while calling model providers, storage
  providers, payment providers, email providers, or other remote systems;
- expose tests proving product writes roll back when required audit inserts
  fail;
- expose tests proving downstream fan-out is not dispatched when the
  transaction rolls back.

Long-running workflows should be modeled as multiple small transactions rather
than one large transaction. For example:

```text
transaction 1: mark parse run running -> audit document.parse.started -> outbox
external work: parser/model/provider execution
transaction 2: mark parse run completed/failed -> audit terminal event -> outbox
```

That keeps state, audit, and fan-out aligned without holding locks across slow
or unreliable external work.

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

## API Module Integration

API modules should inject the audit service through their module dependency
layer, not import a mutable singleton. The workspaces module is the reference:

```text
createWorkspacesDependenciesLayer
  -> WorkspacesRepositoryProvider
  -> WorkspaceQueuePublisherService
  -> WorkspaceAuditService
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

`packages/workspaces` records workspace lifecycle events after workspace
persistence. `workspace.created` is recorded before queue publishing; update and
delete currently have no queue fan-out. Future durable app-owned packages should
follow that shape unless their local docs explain a stronger transaction
boundary.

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

`packages/agents` records delegated-work ledger events directly from the
package service:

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

These audit writes are required. A failed audit write returns an
`AgentsAuditRecordError` after the authoritative ledger write has succeeded,
matching the current non-transactional audit limitation described above.

`packages/audit` is now the first kernel package with a real DB-backed service.
Use its structure as the package-level reference for future behavior packages
that own state, redaction, and cross-module integration.
