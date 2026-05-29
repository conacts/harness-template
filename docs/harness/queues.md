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
platform-scheduled and mirrored in `apps/api/vercel.json`. The template should
not ship dormant outbox cron jobs as a default feature.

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

Classify every post-commit or provider-facing side effect before adding retry
machinery. Use `outbox-backed` when a committed product transition must durably
request downstream work. Use `recomputable/direct` when the work can be safely
rerun from current product state or is an explicitly requested foreground
operation. Use `best-effort/compensated` only with a reason and a follow-up if
durable retry should replace the current behavior.

| Area | Side-effect path | Classification | Reason |
| --- | --- | --- | --- |
| Workspaces | `workspace.created` queue fan-out after workspace/audit commit | `outbox-backed` | Workspace creation must durably request downstream queue work; immediate post-commit dispatch is the first attempt, and retryable rows remain durable for a future explicit package-owned dispatcher or operator path. |
| Workspaces | Immediate post-commit dispatch during create | `outbox-backed` | The immediate publish is only the first attempt for the durable outbox row; failures leave the row retryable. |
| Documents | Storage validation, storage reads, parser execution, AI extraction, parse-run completion | `recomputable/direct` | Parse operations are explicit service calls with durable parse-run state; failed runs can be started again from document/version state. |
| Exports | Render, storage reserve/upload, and final export completion attempt | `recomputable/direct` with compensated cleanup | Export generation is an explicit service/workflow operation with durable export state; provider bytes created before a failed completion are handled by the cleanup outbox row below. |
| Exports | Storage cleanup after failed final export completion | `outbox-backed` cleanup compensation | Provider bytes cannot be rolled back by Postgres; when final completion fails after upload, exports writes `export_storage_cleanup_request` before provider deletion and leaves failed deletes retryable. |
| Connectors | Provider health, sync, artifact fetch, storage upload, and document materialization | `recomputable/direct` | Provider operations are explicit foreground sync/fetch/materialization calls with persisted connection/job/resource state and provider health guards. |
| Agents | Agent run, step, tool invocation, approval, and artifact state writes | `recomputable/direct` | Agent-facing operations are explicit API/service transitions; workflow-backed orchestration should own retries when a run needs durable scheduling. |
| Workflows | Durable workflow starts and step execution | `recomputable/direct` | Workflow runtime owns durable orchestration, retries, sleeps, and run state rather than package-local queue outbox rows. |
| Queues | Vercel queue callback delivery to API handlers | `recomputable/direct` | Vercel Queues owns callback retry; package handlers validate envelopes and execute idempotent product handlers. |
| Storage | Blob upload, read, and delete provider calls | `best-effort/compensated` | Storage metadata uses guarded state transitions; provider byte operations happen outside DB transactions and callers must compensate or retry at the owning product layer. |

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
