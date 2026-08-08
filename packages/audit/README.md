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

## Testing

Use `createAuditTestHarness` from `@repo/audit/testing` for ordinary
memory-backed service tests:

```ts
import { assert, it } from "@effect/vitest"
import { buildRecordAuditEventInput, createAuditTestHarness } from "@repo/audit/testing"
import { Effect } from "effect"

it.effect("records lifecycle audit", () =>
  Effect.gen(function* () {
    const { auditService } = createAuditTestHarness()

    const recorded = yield* auditService.recordAuditEventEffect(
      buildRecordAuditEventInput()
    )
    const events = yield* auditService.listAuditEventsEffect({
      limit: 10,
      organizationId: recorded.organizationId,
    })

    assert.strictEqual(recorded.id, "audit_test_1")
    assert.strictEqual(events.length, 1)
  })
)
```

Each harness gets its own monotonic `audit_test_<n>` id sequence and uses
fresh `Date` instances initialized from `auditTestDate` for both service and
repository clocks. Pass `createId`, `now`, or seeded `records` when a test needs
explicit values. The harness returns both `auditService` for normal lifecycle
tests and `auditRepository` for repository-specific inspection. Importing and
using this injected harness does not load Drizzle or the database schema; the
service resolves its live default repository only when no repository is
injected.

Keep a custom `AuditService` when the behavior under test is audit failure,
selective action failure, or another deliberately non-live service response.
Use `createMemoryAuditEventRepository` directly only for repository-specific
semantics. The shared harness intentionally does not swallow failures or add an
assertion DSL, call capture, product action vocabulary, or generic service
abstraction.

## Integration Contract

Packages that need audit should inject `AuditService` through their dependency
boundary. Do not import a mutable singleton into domain services.

Use this order for simple product-visible lifecycle transitions:

```text
persist authoritative state
  -> record audit event
  -> publish downstream queue/event work
  -> return response
```

Audit is fail-loud. If `recordAuditEventEffect` fails, the owning service should
map the failure into its own typed error and stop downstream fan-out.

When the product state change and required audit event must commit or roll back
together, the owning package should use its package-local
`service/transactions/` runner with the shared `@repo/db` transaction executor.
Repositories remain boring; the audit package does not open cross-package
transactions on behalf of callers.

## Transaction Boundary

Several durable packages now use transaction-aware lifecycle runners for
row-plus-audit writes on the default DB-backed path. Keep provider calls,
storage byte writes, AI calls, queue publishing, and email delivery outside
those short transactions. Read `docs/harness/audit.md` and
`docs/harness/transactional-lifecycle-process.md` before changing this pattern.
