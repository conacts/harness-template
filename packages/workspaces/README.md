# @repo/workspaces

Organization-scoped workspace domain behavior for harness-built applications.

Workspaces are app-owned work containers that sit under Better Auth
organizations. Organizations answer "who owns this?", while workspaces answer
"what work area is this data for?".

## Scope

This package owns:

- workspace-specific typed errors;
- workspace-specific audit recorders;
- Drizzle queries for workspace persistence;
- Effect-backed workspace service behavior;
- audit event emission for workspace lifecycle transitions;
- queue event publication for workspace lifecycle transitions;
- memory repositories and test data helpers.

This package does not own HTTP routes, OpenAPI schemas, CLI commands, Better
Auth organization membership, or product-specific workspace semantics.

API and auth adapters should map their caller identity into `WorkspaceActorContext`
before calling this package. The workspaces package deliberately does not import
`@repo/auth`; it only needs an actor id/type plus the actor's organization
scope.

## Service Surface

Use `createWorkspacesService` for workspace lifecycle behavior:

- `createWorkspaceEffect`
- `getWorkspaceEffect`
- `getWorkspaceSummaryEffect` (organization total plus at most three recent rows)
- `listWorkspacesEffect`
- `updateWorkspaceEffect`
- `deleteWorkspaceEffect`

Repository calls are package-local implementation details. Consumers should use
the service unless they are testing repository behavior directly.

Service methods return durable `WorkspaceRecord` values. HTTP adapters are
responsible for serializing dates and shaping API responses.

Workspace create, update, and delete operations record required lifecycle audit
events through `@repo/audit` inside the lifecycle runner and fail loudly when
audit fails. The current default runner keeps that resolved audit service
external to the local database transaction unless a custom runner binds it to
the same executor. Create commits the workspace and a `workspace.created`
outbox event locally, then makes a post-commit dispatch attempt; publish
failures leave the outbox event in a retryable state for a later dispatcher run
instead of losing the event.

Workspace-specific audit event construction lives in `src/audit/`. The service
should call package-local audit recorders instead of building generic
`@repo/audit` inputs inline.

Workspace-specific queue publishing and handlers live in `src/queues/`. The
service should publish through the workspace outbox dispatcher. API/runtime
adapters decide whether the dispatcher uses the no-op local publisher or Vercel
Queues.

## First useful operation

Use the real service with the package-owned actor, workspace repository, and
outbox testing surfaces. The Vitest boundary owns the Effect runtime:

```ts
import { assert, it } from "@effect/vitest"
import { createAuditTestHarness } from "@repo/audit/testing"
import {
  createInMemoryWorkspaceOutboxRepository,
  createNoopWorkspaceQueuePublisher,
  createWorkspacesService,
} from "@repo/workspaces"
import {
  buildWorkspaceActorContext,
  createInMemoryWorkspaceRepository,
} from "@repo/workspaces/testing"
import { Effect } from "effect"

it.effect("creates a workspace and exposes its lifecycle evidence", () =>
  Effect.gen(function* () {
    const organizationId = "org_first_use"
    const audit = createAuditTestHarness()
    const workspaces = createInMemoryWorkspaceRepository()
    const outbox = createInMemoryWorkspaceOutboxRepository()
    const service = createWorkspacesService({
      audit: audit.auditService,
      getOutboxRepository: () => outbox,
      getRepository: () => workspaces.repository,
      queuePublisher: createNoopWorkspaceQueuePublisher(),
    })

    const workspace = yield* service.createWorkspaceEffect(
      buildWorkspaceActorContext({ organizationId }),
      {
        name: "First Workspace",
        organizationId,
        slug: "first-workspace",
      }
    )
    const auditEvents = yield* audit.auditService.getResourceTimelineEffect({
      organizationId,
      resource: { id: workspace.id, type: "workspace" },
    })

    assert.strictEqual(workspaces.records()[0]?.id, workspace.id)
    assert.strictEqual(auditEvents[0]?.action, "workspace.created")
    assert.strictEqual(outbox.records()[0]?.status, "delivered")
  })
)
```

This example selects direct custom in-memory persistence by injecting the
workspace repository. It is provider-free but does not reproduce transactional
rollback across the workspace, audit, and outbox stores. The no-op publisher
performs no network work; its successful post-write dispatch leaves the
observable outbox event `delivered`.

## Transaction Matrix

| Transition | Service Method | Mode | Local Transaction Writes | External Work |
|---|---|---|---|---|
| Create workspace | `createWorkspaceEffect` | database transaction + fail-loud audit + durable post-commit fan-out | `workspace`, `workspace_outbox_event`; audit joins only when the selected runner binds it to the same unit | outbox dispatch after commit |
| Update workspace | `updateWorkspaceEffect` | database transaction + fail-loud audit | `workspace`; audit joins only when the selected runner binds it to the same unit | none |
| Delete workspace | `deleteWorkspaceEffect` | database transaction + fail-loud audit | `workspace`; audit joins only when the selected runner binds it to the same unit | none |
| Get/list workspaces | `getWorkspaceEffect`, `getWorkspaceSummaryEffect`, `listWorkspacesEffect` | read-only | none | none |

Queue provider calls are deliberately outside the create transaction. The
`workspace.created` outbox row is written inside the transaction, then
dispatched after commit. Use direct post-commit fan-out only for side effects
that are acceptable to lose or recompute. Use an outbox row when the product
state transition must durably request async work, notifications, cleanup, or
workflow starts.

Workspaces retains a compatibility exception to the general persistence-mode
rule. An explicit `runLifecycleTransactionEffect` selects caller-owned custom
transaction behavior. Without that runner, a custom workspace repository
selects direct/non-atomic mode, while an audit override alone does not disable
the database runner.

The current database runner receives the resolved audit service from the
dependency layer, including zero-option wiring. Unless that audit service is
constructed from the same transaction executor, it is external to the
workspace transaction. An audit failure still aborts and rolls back local
workspace/outbox writes before queue fan-out, but a successful external audit
write cannot be rolled back if a later local write fails. Full atomicity across
workspace state, outbox intent, and audit requires a custom lifecycle runner
that binds all three repositories to one transaction or equivalent unit.

## API Adapter

HTTP routes live in `packages/api/src/modules/workspaces`, not in this package.
The API module is intentionally thin:

- require an organization-scoped API key;
- adapt request bodies into workspace service calls;
- map workspace errors into API wire errors;
- publish OpenAPI schemas for the HTTP contract.

The current API-visible path remains:

```text
GET    /workspaces
POST   /workspaces
GET    /workspaces/{workspaceId}
PATCH  /workspaces/{workspaceId}
DELETE /workspaces/{workspaceId}
```
