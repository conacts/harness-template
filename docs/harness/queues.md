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

This is the source of truth for current post-commit and provider-facing paths.
It classifies behavior; it does not authorize a generic outbox, queue, workflow,
or retry loop. Use these classifications consistently:

- `transactional write`: product state and every required audit row commit or
  roll back in one short owner-package transaction;
- `outbox-backed`: the product transaction also persists deterministic intent
  that remains dispatchable after a crash or provider failure;
- `process-local compensation`: foreground orchestration attempts to undo a
  completed provider effect, but the attempt itself is not crash durable;
- `recomputable/direct`: an explicit operation or durable outer runtime can
  repeat the work from authoritative state, subject to the owner package's
  idempotency rules; and
- `required non-atomic audit`: a framework-owned product write commits before
  its required audit hook runs. Audit failure remains fail-loud but cannot roll
  back the product row, so recovery must reconcile the persisted state instead
  of blindly retrying the mutation; and
- `accepted best-effort`: loss is explicitly acceptable to the owner. This is
  never an implicit fallback for failed audit, provider, storage, payment, or
  product-correctness work.

### Mature durable package matrix

Each mature durable package has an explicit row below. A row may name more than
one classification because lifecycle persistence and external work occupy
different phases.

| Package | Authoritative lifecycle and required audit | External, provider, or storage work | Classification | Failure disposition |
| --- | --- | --- | --- | --- |
| Agents (`packages/agents`) | Profile, run, step, tool-invocation, approval, artifact, and terminal run writes commit with their required `agent.*` audit event. | Model loops, tool execution, chat commits, storage writes, and provider calls run outside ledger transactions. Workflow-backed execution supplies the durable outer runtime when selected. | `transactional write`; `recomputable/direct` | Accepted owner split: the product tool owns mutation idempotency and audit. The agent ledger records the result and must not blindly replay a tool merely because result recording failed. |
| AI (`packages/ai`) | A pending generation plus `ai.generation.started` commits before provider work; completion or failure plus its required audit event commits afterward. | Fake, recorded, or live model execution and output validation occur between lifecycle transactions. Live calls omit `maxRetries`, so the installed AI SDK's default retry policy applies within that one recorded generation. | `transactional write`; `recomputable/direct` | Accepted explicit-operation boundary: after any SDK-internal retries are exhausted, provider failures become terminal failed generations. A terminal-record failure fails loudly. The package has no generation outbox and does not automatically replay or create another generation; callers may explicitly start a new one. |
| Auth (`packages/auth`) | Better Auth owns invitation and organization-profile rows. An organization profile update commits before the required `organization.profile.updated` audit hook, so the product row and audit event are intentionally not atomic. | Invitation creation invokes the Auth-owned callback, which validates the persisted pending invitation before `@repo/email` renders and sends it. Provider failure propagates through Better Auth; the email service supplies a deterministic idempotency key and retry classification but does not retry. | `required non-atomic audit`; `recomputable/direct` | Accepted documented framework boundary. Profile-audit failure returns an unavailable outcome and requires the caller to refresh and confirm persisted state. Invitation recovery remains Auth-owned and must inspect the pending invitation instead of treating request failure as proof that no row or provider effect exists. Neither path is best-effort. |
| Chat (`packages/chat`) | Chat, participant, message, citation, and stream lifecycle writes commit with required `chat.*` audit events. Message attachment is an explicitly direct ledger write with no required audit event in the current contract. | Chat SDK adapters, AI/agent work, and streaming happen outside the ledger transaction and before the matching message or terminal stream commit. | `transactional write`; `recomputable/direct` | Accepted owner split: the chat ledger is durable, while a platform adapter or durable agent/workflow runtime owns delivery and retry. The package does not treat Chat SDK memory state as production durability. |
| Connectors (`packages/connectors`) | Connection, sync, resource, and artifact lifecycle transitions commit with their required connector audit events. | Provider health, sync, and fetch operations are explicit calls. Materialization uploads storage bytes, then creates a connector-backed document version; document failure triggers foreground storage deletion. | `transactional write`; `recomputable/direct`; `process-local compensation` | Accepted explicit orchestration: sync state and provider retry classification support a new bounded run. Materialization cleanup failure returns the non-secret storage object id for targeted recovery; it does not imply a connector outbox. |
| Documents (`packages/documents`) | Document, version, and guarded parse-run start/complete/fail transitions commit with required document audit events; completion also commits chunks and source spans. | Owner-scoped storage reads, parser execution, and optional AI extraction run outside the document transaction. | `transactional write`; `recomputable/direct` | Accepted explicit-attempt boundary: parser/storage failures mark the started parse run failed when control returns. A later parse is a new explicit attempt; no parser or AI call is silently retried from a database transaction. |
| Evidence (`packages/evidence`) | Claim creation, citation attachment, and support-status updates commit with their required evidence audit events. | The package performs organization-consistent durable lookups only; it does not call storage, providers, queues, workflows, or AI. | `transactional write` | Covered. There is no cross-system side effect or best-effort path in the current evidence lifecycle. |
| Exports (`packages/exports`) | Export create/complete/fail transitions commit with required export audit events. A cleanup request is persisted before uploaded-byte deletion is attempted. | Rendering and storage reserve/upload occur in foreground orchestration. Completion failure after upload triggers immediate deletion; failed deletion leaves the cleanup request retryable. | `transactional write`; `process-local compensation`; `outbox-backed` | Covered durable compensation. `export_storage_cleanup_request` is durable product intent and can be dispatched from export/storage state without publishing a queue event. |
| Payments (`packages/payments`) | Customer, providerless checkout intent, completion, and subscription snapshot writes commit with required billing audit events. The safe provider Session id is attached to the existing pending intent after Stripe returns. | Customer provisioning calls Stripe before the local customer and audit records. That provider-before-record path uses an organization-scoped Stripe customer idempotency key; after Stripe returns, local persistence refetches and reuses the active organization or provider customer on create conflict. Hosted Checkout then persists its audited providerless intent before Session creation. A matching Session retry reuses its checkout id, Price, URLs, expiration, and idempotency key while the safe creation horizon remains; webhook verification and subscription retrieval also stay outside payment transactions. | `transactional write`; `recomputable/direct` | Customer creation failure or a lost response leaves no local customer or checkout intent; retry reuses the organization key before local customer persistence and conflict recovery. Session creation failure or a lost response leaves the providerless intent authoritative and resumable with the same parameters and key; an ambiguous intent continues to block replacement until provider-backed reconciliation proves it terminal. |
| Workspaces (`packages/workspaces`) | Create transactionally commits the workspace and `workspace.created` outbox row; update and delete transactionally commit their local row changes. Required audit is fail-loud inside the lifecycle runner but remains external to the current default transaction unless a custom runner binds it to the same unit. | The package makes an immediate queue dispatch attempt after the local commit; provider failure leaves the outbox row retryable. | `transactional write` for local owner rows; fail-loud external audit by default; `outbox-backed` | Covered durable fan-out. Audit failure rolls back local owner writes, but a successful external audit cannot roll back after a later local failure. A deterministic queue idempotency key and guarded delivered/retryable transitions make dispatch recoverable without weakening the workspace commit. |

### Supporting runtime and provider primitives

These packages support the mature owners above but do not replace their product
durability decisions.

| Primitive | Current side-effect boundary | Classification | Owner rule or follow-up |
| --- | --- | --- | --- |
| Queues (`packages/queues`) | Publishing is a direct Vercel Queues provider call; callback delivery is retried by Vercel and dispatched to a feature-owned idempotent handler with an explicit access handoff. | `accepted best-effort` only for owner-declared losable or recomputable fan-out; otherwise `outbox-backed`; callback execution is `recomputable/direct` | The feature package, not `packages/queues`, decides whether product intent needs an outbox. Direct post-commit publishing is forbidden when loss would violate product correctness. |
| Workflows (`packages/workflows`) | Vercel Workflow owns durable step scheduling, retry, sleep, and replay; package services still own domain lifecycle and idempotency. | `recomputable/direct` | Retry only idempotent operations or operations with a real idempotency key. A workflow does not make a non-idempotent package mutation safe by itself. |
| Email (`packages/email`) | Local capture is process-local test state. Resend delivery is an explicit provider call with a deterministic invitation idempotency key; the service reports retryability and fails the calling Better Auth operation on delivery failure. | `recomputable/direct`; local capture is accepted process-local test behavior | `packages/auth` owns the current invitation-delivery and recovery boundary; a provider failure cannot be reported as successful delivery. No product email outbox exists. A future flow that must preserve delivery intent independently of the request must add that intent in its product owner rather than retry inside the provider adapter. |
| Storage (`packages/storage`) | Blob upload/delete and metadata transitions cannot share a transaction. The service uses deterministic keys, guarded lifecycle transitions, and foreground cleanup where it owns enough context. | `process-local compensation` | [HAR-90](https://linear.app/coldets/issue/HAR-90/storage-persist-repair-state-for-uploadmetadata-divergence) owns durable repair state for successful upload followed by metadata persistence failure. A product owner may need its own durable compensation intent; blind upload retry remains unsafe. |

No mature package above currently declares a correctness-bearing provider,
audit, storage, payment, or fan-out effect as accepted best-effort. The only
accepted best-effort provider path is feature-declared direct queue fan-out whose
loss is explicitly safe or whose work is recomputable from authoritative state.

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
