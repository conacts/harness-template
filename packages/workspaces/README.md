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

Workspace create, update, and delete operations record lifecycle audit events
through `@repo/audit` inside the workspace lifecycle transaction. Create records
`workspace.created` and a `workspace.created` outbox event before commit. The
service then makes a post-commit dispatch attempt; publish failures leave the
outbox event in a retryable state for a later dispatcher run instead of losing
the event.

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

| Transition | Service Method | Mode | Atomic Writes | External Work |
|---|---|---|---|---|
| Create workspace | `createWorkspaceEffect` | transactional commit + durable post-commit fan-out | `workspace`, `audit_event`, `workspace_outbox_event` | outbox dispatch after commit |
| Update workspace | `updateWorkspaceEffect` | transactional | `workspace`, `audit_event` | none |
| Delete workspace | `deleteWorkspaceEffect` | transactional | `workspace`, `audit_event` | none |
| Get/list workspaces | `getWorkspaceEffect`, `getWorkspaceSummaryEffect`, `listWorkspacesEffect` | read-only | none | none |

Queue provider calls are deliberately outside the create transaction. The
`workspace.created` outbox row is written inside the transaction, then
dispatched after commit. Use direct post-commit fan-out only for side effects
that are acceptable to lose or recompute. Use an outbox row when the product
state transition must durably request async work, notifications, cleanup, or
workflow starts.

Injected audit services do not disable the default DB transaction path. If the
audit write fails, workspace create/update/delete writes roll back before queue
fan-out. Injecting a custom repository opts into custom persistence mode; callers
that need a transaction-aware custom repository should provide
`runLifecycleTransactionEffect` instead of relying on the direct repository
resolver.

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
