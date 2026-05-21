# @repo/audit

Append-only audit history for artifact workflow products.

Read `docs/harness/audit.md` for the durable architecture contract.

The audit package records who did what, to which resource, in which
organization, with what outcome, and under which request, workflow, or
correlation context.

Audit is not event sourcing yet. Product tables remain the source of current
state; audit events provide durable history and accountability.

## Scope

This package owns:

- audit event schemas;
- audit-specific typed errors;
- audit service behavior;
- Drizzle queries for audit persistence;
- redacted metadata handling;
- audit test helpers.

This package does not own product-specific action semantics. Product packages
define their own action names while using the shared audit event contract.

## Event Shape

Audit events follow this shape:

```text
actor -> action -> resource -> outcome -> metadata -> timeline
```

Examples:

```text
workspace.created
document.upload.completed
document.parse.failed
ai.operation.completed
export.created
```

## Storage

Audit metadata must be safe to expose later. Do not store raw prompts, raw
documents, provider responses, tokens, cookies, headers, or secrets in
`metadata_json`.

## Service Surface

Use `createAuditService` for package behavior:

- `recordAuditEventEffect` appends one audit event with redacted JSON metadata.
- `listAuditEventsEffect` lists recent events for one organization.
- `getResourceTimelineEffect` lists recent events for one organization-owned
  resource.

Repository calls are package-local implementation details. Consumers should use
the service unless they are testing repository behavior directly.

## Integration Contract

Packages that need audit should inject `AuditService` through their dependency
boundary. Do not import a mutable singleton into domain services.

Use this order for product-visible lifecycle transitions:

```text
persist authoritative state
  -> record audit event
  -> publish downstream queue/event work
  -> return response
```

Audit is fail-loud. If `recordAuditEventEffect` fails, the owning service should
map the failure into its own typed error and stop downstream fan-out.

The workspaces module is the first reference integration. It records
`workspace.created` after workspace persistence and before queue publishing.

## Current Limit

The current repository does not yet provide a shared transaction boundary that
spans product repositories and the audit repository. Until that exists, do not
pretend audit is transactional. If a workflow needs all-or-nothing semantics,
add a transaction-aware boundary instead of making audit best-effort.
