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
events through `@repo/audit` inside the lifecycle runner. The default database
runner constructs the workspace, audit, and outbox repositories from the same
transaction executor, so every required write commits or rolls back together.
Create then makes a post-commit dispatch attempt; a provider publish failure
leaves the outbox event retryable for a later dispatcher run and still returns
the committed workspace.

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
      persistenceMode: "direct",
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

This example explicitly selects direct in-memory persistence. It is
provider-free but does not reproduce transactional rollback across the
workspace, audit, and outbox stores. The no-op publisher performs no network
work; its successful post-write dispatch leaves the observable outbox event
`delivered`.

## Persistence Modes

`createWorkspacesService` and `createWorkspacesDependenciesLayer` use one
discriminated composition contract:

| Mode | Construction contract | Guarantee |
| --- | --- | --- |
| `database` | Omit `persistenceMode` or pass `"database"`. Persistence overrides are forbidden; `queuePublisher` remains optional. | The package constructs workspace, audit, and outbox repositories from one database transaction executor. |
| `direct` | Pass `"direct"`. `audit` is optional. Supply `getRepository` and `getOutboxRepository` together, or omit both. A custom runner is forbidden. | Calls remain typed and fail loudly, but earlier writes can remain after a later failure. |
| `custom-transaction` | Pass `"custom-transaction"` with `runLifecycleTransactionEffect`, `getRepository`, and `getOutboxRepository`. The runner supplies its transaction-scoped audit service. | The caller owns and must prove atomicity. The root repository view used before a mutation and the outbox view used after commit must reflect the runner's stores. |

Invalid combinations fail both the TypeScript contract and runtime validation,
so adding one test dependency cannot silently downgrade the production
transaction.

Repository resolvers are stable-view ports, not fresh-store factories. The
service may resolve the workspace repository before a transaction and the
outbox repository again for post-commit dispatch. Direct and custom callers
must therefore return repository views backed by the same state on every
resolution. Construct in-memory repositories once, as the first-use example
does, rather than constructing them inside `getRepository` or
`getOutboxRepository`. HAR-169 owns a package-local testing harness that will
make this safe composition less repetitive.

## Transaction Matrix

| Transition | Service Method | Mode | Local Transaction Writes | External Work |
|---|---|---|---|---|
| Create workspace | `createWorkspaceEffect` | database transaction + durable post-commit fan-out | `workspace`, required `workspace.created` audit, `workspace_outbox_event` | outbox dispatch after commit |
| Update workspace | `updateWorkspaceEffect` | database transaction | `workspace`, required `workspace.updated` audit | none |
| Delete workspace | `deleteWorkspaceEffect` | database transaction | `workspace`, required `workspace.deleted` audit | none |
| Get/list workspaces | `getWorkspaceEffect`, `getWorkspaceSummaryEffect`, `listWorkspacesEffect` | read-only | none | none |

Queue provider calls are deliberately outside the create transaction. The
`workspace.created` outbox row is written inside the transaction, then
dispatched after commit. Use direct post-commit fan-out only for side effects
that are acceptable to lose or recompute. Use an outbox row when the product
state transition must durably request async work, notifications, cleanup, or
workflow starts.

A queue provider failure is captured as retryable outbox state; it does not
reinterpret a committed workspace transition as failed.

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
