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
- `listWorkspacesEffect`
- `updateWorkspaceEffect`
- `deleteWorkspaceEffect`

Repository calls are package-local implementation details. Consumers should use
the service unless they are testing repository behavior directly.

Service methods return durable `WorkspaceRecord` values. HTTP adapters are
responsible for serializing dates and shaping API responses.

Workspace create, update, and delete operations record lifecycle audit events
through `@repo/audit` after workspace persistence. Create records
`workspace.created` before queue publication. Audit and queue failures are
fail-loud so callers cannot mistake partial side effects for a fully completed
lifecycle transition.

Workspace-specific audit event construction lives in `src/audit/`. The service
should call package-local audit recorders instead of building generic
`@repo/audit` inputs inline.

Workspace-specific queue publishing and handlers live in `src/queues/`. The
service should publish through `WorkspaceQueuePublisher`; API/runtime adapters
decide whether that publisher is the no-op local publisher or Vercel Queues.

## Transaction Matrix

| Transition | Service Method | Mode | Atomic Writes | External Work |
|---|---|---|---|---|
| Create workspace | `createWorkspaceEffect` | transactional commit + post-commit fan-out | `workspace`, `audit_event` | queue publish after commit |
| Update workspace | `updateWorkspaceEffect` | transactional | `workspace`, `audit_event` | none |
| Delete workspace | `deleteWorkspaceEffect` | transactional | `workspace`, `audit_event` | none |
| Get/list workspaces | `getWorkspaceEffect`, `listWorkspacesEffect` | read-only | none | none |

Queue publishing is deliberately outside the create transaction. If workspace
creation must eventually guarantee queue delivery, add an outbox row inside the
workspace transaction before dispatching it from a separate worker.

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
