# Queues

This repository uses Vercel Queues as the internal async event primitive.

The API owns both sides of the flow: product routes publish queue events, and
Vercel invokes API-owned consumer functions. Frontend applications call the API;
they do not publish directly to queues or hold queue credentials.

Vercel Queues is not a public webhook relay. It is the right default for
app-owned asynchronous work where the producer and consumer both live in our API
deployment boundary. If an external provider needs to call us, model that as a
normal authenticated API webhook endpoint first. If we later need
queue-to-public-HTTP fanout, add that as an explicit provider-specific
integration instead of hiding it inside the queue package.

## Boundaries

- `packages/queues` owns provider-facing Vercel Queues helpers: env validation,
  topic naming, event envelopes, publisher helpers, callback consumer helpers,
  and focused tests.
- `packages/api/src/modules/queues` owns API handler registration and maps
  module validation failures into queue event errors.
- Feature packages own their queue capability folder. For example, workspace
  queue publishing and handlers live in `packages/workspaces/src/queues/`.
- `apps/api/src/queues/*` owns Vercel consumer function entrypoints. These files
  should stay thin and delegate to `@repo/api`.
- `apps/api/vercel.json` owns push-mode consumer trigger wiring.

Do not add a local queue service app. Vercel Queues local development uses the
Vercel Queue Service and SDK callback wiring; it does not need a separate local
daemon.

Do not route external provider callbacks through Vercel Queues by default.
Stripe, Resend, GitHub, Linear, or other provider webhooks should terminate at
API routes that verify provider signatures and then publish internal queue
events only after the inbound request has been accepted.

## Event Envelope

Vercel Queues transports a shared event envelope:

```ts
{
  id: "evt_...",
  event: "workspace.created",
  version: 1,
  occurredAt: "2026-05-19T00:00:00.000Z",
  payload: {},
}
```

The package validates this shape before publishing and before dispatching
callbacks. Keep event names dot-delimited, lowercase, and action-oriented.

Queue consumers that call protected product services must receive an explicit
access handoff through the handler context, not infer permissions from the event
payload or queue topic. Use `DispatchQueueEventInput.accessHandoff` for the
verified actor, allowed action ids, and permission grants that the handler will
pass to package services. If no verified actor exists, the handler should fail
before durable product state changes.

## Topics

The package defines stable topic names:

```txt
events
workspace-events
email-events
```

Vercel topic names must use letters, numbers, underscores, or hyphens. The
package validates that contract before sending.

Topic prefixes are explicit. Set `QUEUE_TOPIC_PREFIX` only when a deployment or
manual test intentionally needs a prefixed topic name such as
`preview-workspace-events`. Do not silently derive prefixes from worktree names:
Vercel push-mode consumers are configured in `vercel.json`, so producer topic
names and consumer trigger topics must stay aligned.

## Publishing

Use `publishQueueEvent` from `@repo/queues` for provider-facing sends:

```ts
await publishQueueEvent({
  event: queueEventNames.workspace.created,
  payload: {
    workspaceId,
  },
})
```

The helper chooses a default topic from the event family, creates the envelope,
validates send options, and delegates to `@vercel/queue`.

Application code should usually stay one layer higher than this. Feature
services publish through their package-local queue capability folder, for
example `WorkspaceQueuePublisher.publishWorkspaceCreatedEffect`. The Vercel API
entrypoint `apps/api/src/server.ts` wires that seam to Vercel Queues with
`createVercelWorkspaceQueuePublisher()`.

Package services should not call `@repo/queues` directly. Add a package-owned
queue publisher or handler in `src/queues/`, inject it through the package
dependency layer, and keep provider-specific Vercel wiring at the API/runtime
boundary.

Use direct post-commit queue publishing only when losing the fan-out is
acceptable or the work can be recomputed from product state. When the product
transition must durably request downstream work, write a package-owned outbox
row inside the same transaction as the product/audit rows, then dispatch it
after commit. `packages/workspaces` owns the first narrow slice of this pattern:
workspace creation writes a `workspace_outbox_event` row for `workspace.created`,
dispatches it with a deterministic queue idempotency key, marks successful
publishes delivered, and leaves publish failures retryable for a later
dispatcher run.

`packages/exports` owns a non-queue cleanup outbox for uploaded storage bytes
that need compensation after export completion fails. The
`export_storage_cleanup_request` row is written before provider byte deletion is
attempted, then marked `completed` or `retryable`. This is deliberately not a
Vercel Queues event because storage cleanup can be retried directly from durable
export/storage state without publishing a product event.

Outbox rows are durable product intent, not cron jobs. Dispatchers are runtime
adapters for that intent. A package may make an immediate post-commit dispatch
attempt, expose a bounded operator command, run through a workflow step, or add a
platform cron when scheduling is truly required. Do not add a cron route or
`packages/cron` metadata for an outbox drain unless the job is intentionally
platform-scheduled and mirrored in `apps/api/vercel.json`. The template does not
ship dormant outbox cron jobs by default.

`apps/api/src/server.ts` wires Vercel Queues only in the Vercel runtime. Normal
`pnpm dev`, `pnpm start`, and `pnpm test:e2e` runs should not require hosted
queue credentials or publish remote queue messages. Use package/API unit tests
for the contract, and use Vercel Development env only when explicitly testing
hosted queue behavior.

The API app builds through Nitro for Workflow DevKit. In Vercel builds, Nitro
emits Build Output API artifacts, so source `vercel.json` queue triggers are
copied into generated function configs by
`apps/api/scripts/build-vercel-queue-consumers.mjs`. Keep the trigger source in
`apps/api/vercel.json`; do not hand-edit `.vercel/output`.

## Async Side-Effect Inventory

This inventory classifies the current post-commit and provider-facing paths.
Use `outbox-backed` when a committed product transition must durably request
downstream work. Use `recomputable/direct` when an explicit operation or durable
runtime can safely repeat work from current product state. Use
`best-effort/compensated` only when the authoritative owner documents the
failure boundary and compensation. A broader cross-package enforcement matrix
remains separate work; this table records the current owners and contracts.

| Area | Authoritative owner | Side-effect path | Classification | Reason |
| --- | --- | --- | --- | --- |
| Workspaces | `packages/workspaces` | `workspace.created` queue fan-out after workspace/audit commit, including its immediate first dispatch attempt | `outbox-backed` | Workspace creation commits the outbox row with product and audit state. Publish failures remain retryable, and the package-owned dispatcher preserves delivered as a terminal state. |
| Exports | `packages/exports` | Render, storage reserve/upload, and final export completion | `best-effort/compensated` | Export orchestration is explicit foreground work. When upload succeeds but completion fails, exports first persists an idempotent cleanup request, then attempts provider deletion. |
| Exports | `packages/exports` | Dispatch of `export_storage_cleanup_request` | `outbox-backed` | The cleanup request is durable product intent; failed deletes remain retryable and can resume from export/storage state without a queue event. |
| Documents | `packages/documents` | Storage validation/read, parser or AI execution, and parse-run completion/failure | `recomputable/direct` | External work stays outside document transactions. Durable version and parse-run state supports a new explicit parse attempt, while guarded terminal transitions prevent competing results. |
| Connectors | `packages/connectors` | Provider health, sync, and artifact fetch workflows | `recomputable/direct` | Calls are explicit service operations with durable connection, sync-job, cursor, resource, artifact, and retry-classification state. A future async runner must wrap the existing action boundary. |
| Connectors | `packages/connectors` | Storage upload followed by connector-backed document-version creation | `best-effort/compensated` | Materialization is explicit orchestration outside connector transactions. Document-version failure triggers foreground deletion of the uploaded storage object; no connector outbox is implied. |
| Agents | `packages/agents` | Model loop, tool execution, and storage/provider work around durable run records | `recomputable/direct` | External work stays outside short ledger transactions. The package records run, step, tool, approval, and artifact outcomes; workflow-backed orchestration owns durable scheduling when used. |
| Workflows | `packages/workflows` | Workflow starts and step execution | `recomputable/direct` | Vercel Workflow is the durable outer runtime and owns step retries, sleeps, and replay; package services retain domain idempotency and failure rules. |
| Queues | `packages/queues` plus the feature handler owner | Vercel queue callback delivery to API-owned handlers | `recomputable/direct` | Vercel Queues owns callback retry. Shared helpers validate the envelope, while feature packages own idempotent product handling and access handoff. |
| Storage | `packages/storage` | Blob upload, read, and delete calls around guarded storage metadata transitions | `best-effort/compensated` | Provider calls cannot share a Postgres transaction. Storage guards lifecycle transitions; the calling product owner must compensate or provide durable retry for cross-system divergence. |

## Consuming

Use the API module consumer wrapper for product handlers:

```ts
export const POST = createApiQueueConsumer()
export default createApiQueueNodeConsumer()
```

The `POST` export keeps the source handler compatible with Web API route
runtimes. The default export is a Node callback used by the generated Build
Output API queue function. Both register `createDefaultQueueHandlers()` and use
a bounded
retry policy. Push-mode consumers are configured in `apps/api/vercel.json`:

```json
{
  "functions": {
    "src/queues/workspace-events.ts": {
      "experimentalTriggers": [
        {
          "type": "queue/v2beta",
          "topic": "workspace-events"
        }
      ]
    }
  }
}
```

Vercel Queue consumer functions are air-gapped from public HTTP traffic and are
invoked by Vercel's internal queue infrastructure.

## Environment

`packages/queues/src/env.ts` validates optional provider values:

```txt
QUEUE_TOPIC_PREFIX
VERCEL_REGION
VERCEL_DEPLOYMENT_ID
```

The Vercel Queues SDK authenticates with Vercel OIDC. On Vercel, OIDC is
provided by the platform. For explicit hosted-queue testing outside Vercel, link
the API Vercel project and pull Development env so the SDK can refresh and use the
local OIDC token. Do not add a separate queue credential env var.

## Local Development

For local queue publishing against Vercel Queues, link the API Vercel project and pull
Development env:

```bash
pnpm vercel:link:api
pnpm vercel:env:pull:api
```

The normal harness dev process still starts only local application services:
API, app, web, React Email preview, and Drizzle Studio. Queue callback behavior
should be tested with package/API unit tests unless a workflow explicitly needs
hosted provider access.

## References

- [Vercel Queues](https://vercel.com/docs/queues)
- [Vercel Queues Quickstart](https://vercel.com/docs/queues/quickstart)
- [Vercel Queues SDK](https://vercel.com/docs/queues/sdk)
