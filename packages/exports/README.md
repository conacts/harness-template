# @repo/exports

Turns durable product state into stored, auditable, reproducible
customer-facing artifacts.

This package was generated with:

```sh
pnpm gen package --args name=exports,kind=durable-primitive
```

## Package Status

`durable-primitive` (Durable Primitive)

The first implementation target is JSON and Markdown export artifacts only.
PDF, DOCX, XLSX, CSV, HTML, direct download URLs, sharing, and product-specific
packet templates are intentionally deferred.

## Boundary

`packages/exports` owns:

- export artifact lifecycle records;
- export status and format vocabulary;
- generic source-resource pointers;
- storage object linkage for completed artifacts;
- storage cleanup requests for uploaded bytes that need compensation after
  completion failure;
- pure JSON and Markdown renderer contracts;
- package-specific typed errors;
- Effect-backed service behavior;
- repository interfaces and adapters;
- reusable test builders and factories under `src/testing/`.

`packages/exports` does not own:

- document parsing;
- evidence support scoring;
- AI prompt execution;
- SEC-1, GOV-2, ACC-1, or other product-specific report semantics;
- file-format engines beyond the initial JSON and Markdown render boundary;
- CLI commands or app process wiring.

Product packages should prepare the export payload and choose the customer
meaning. This package stores and tracks the produced artifact.

## Vocabulary

- Table name: `export_artifact`
- Route prefix: `/exports`
- Formats: `json`, `markdown`
- Statuses: `pending`, `completed`, `failed`
- Required audit events:
  - `export.created`
  - `export.completed`
  - `export.failed`

## Current Slice

The package now exposes the core lifecycle:

- `createExportEffect` creates a pending export artifact record.
- `renderAndStoreExportEffect` creates a pending export, renders bytes, stores
  them through `packages/storage`, completes the export, and records durable
  cleanup requests when completion fails after upload.
- `completeExportEffect` marks a pending export completed and links the stored
  artifact object.
- `failExportEffect` marks a pending export failed with a sanitized error
  summary.
- `getExportEffect` reads one export artifact by organization scope.
- `listExportsEffect` lists export artifacts by organization and optional
  workspace scope.

`createExportEffect` requires an explicit access authorization context and runs
the `exports.create` action policy before the lifecycle transaction begins. The
access actor is separate from the audit actor; callers must pass authorization
facts derived from their authenticated API key, user, agent run, workflow, or
system context rather than reusing lossy audit identity.

After action authorization and before export/audit persistence,
`createExportEffect` validates recognized source types through the injected
`ExportSourceResourceValidator`. `evidence_claim`, `document`, `agent_run`, and
`agent_artifact` are owner-resolved; missing, foreign-organization, and
workspace-mismatched targets return the same non-disclosing not-found error.
Known types fail closed without a configured owner reader. Other types remain
opaque descriptive lineage and are not dispatched.

The default service uses the Drizzle repository and lifecycle transaction runner.
Create, complete, and fail transitions commit the export row and required audit
event together.

Completion uses the Storage-owned
`createExportCompletionStorageObjectEligibilityPredicate` inside the guarded
Export update. Storage owns organization, availability, export-purpose,
byte-size, and checksum eligibility; Exports owns the single
`pending -> completed` mutation and required audit event. The predicate accepts
the active transaction executor and performs no provider IO, so validation does
not create a check-then-write race.

## Transaction Matrix

Keep each row focused on one authoritative product state transition.

| State Transition | Service Method | Mode | Atomic Writes | External Work Outside Transaction | Tests |
| --- | --- | --- | --- | --- | --- |
| Create export artifact | `createExportEffect` | transactional | `export_artifact`, `audit_event` | none | unit + integration |
| Render and store export | `renderAndStoreExportEffect` | orchestration | create/complete/fail rows through lifecycle transactions | rendering, storage reserve, storage upload | unit |
| Complete export artifact | `completeExportEffect` | transactional | owner-predicate-guarded `export_artifact`, `audit_event` | rendering and storage upload already completed; the Storage predicate performs no provider call | unit + integration |
| Fail export artifact | `failExportEffect` | transactional | `export_artifact`, `audit_event` | failed render/storage/provider work already happened | unit |
| Request uploaded storage cleanup | `renderAndStoreExportEffect` completion-failure compensation | fail-loud/non-atomic | `export_storage_cleanup_request` | storage byte delete dispatch happens after the cleanup request is persisted | unit + integration |
| Read export artifact | `getExportEffect` | read-only | none | none | unit |
| List export artifacts | `listExportsEffect` | read-only | none | none | unit + integration |

Mode values: `transactional`, `orchestration`, `fail-loud/non-atomic`,
`external-work-only`, or `read-only`.

## Transaction Checklist

- What is the one product state transition?
- Does it write product-visible state?
- Does it emit required audit?
- Does it need all-or-nothing rollback with that audit event?
- Are provider, queue, workflow, email, storage, Stripe, parser, and AI calls
  outside the transaction?
- If transactional, does the runner live in `src/service/transactions/`?
- If non-atomic, is the reason documented in this matrix?

## Service Surface

Use `createExportsService` for package behavior. Keep expected failures in
`src/errors.ts`, and prefer package-specific error wrappers when downstream
providers, audit, storage, queues, or repositories fail.

## Renderer Boundary

Use `ExportRenderer<TInput>` when product packages need to turn product state
into bytes before storing the completed artifact. Renderers are pure and return
`RenderedExport` with:

- body;
- MIME type;
- file extension;
- UTF-8 byte size;
- SHA-256 checksum.

`createJsonExportRenderer` produces stable, sorted, pretty JSON with a trailing
newline. `createMarkdownExportRenderer` produces title/body Markdown with a
trailing newline. Renderer failures use `ExportRenderError`.

Renderers must not call databases, storage, APIs, providers, queues, workflows,
or AI. Rendering and storage upload happen before `completeExportEffect`; the
completion transaction only commits the export row and audit event.

`renderAndStoreExportEffect` is the package-owned orchestration helper for this
sequence:

```txt
create pending export
  -> render outside transaction
  -> reserve storage object
  -> upload bytes
  -> complete export transactionally
```

If rendering or storage fails after creation, the helper marks the export failed
and returns the original render/storage failure. The failed transition is also
audited transactionally.

If storage upload succeeds but the completion transaction fails, the helper
persists an `export_storage_cleanup_request` with a deterministic idempotency
key before attempting provider byte deletion. Successful cleanup marks the
request completed; delete failures leave a retryable request for a later
dispatcher without downgrading the original completion failure.

## API Adapter

`packages/api/src/modules/exports` exposes the minimal API surface:

- `POST /exports` renders JSON or Markdown input, stores the bytes through the
  storage-backed service helper, enforces `export_artifact:create` through the
  exports service access gate, and returns the completed export artifact.
- `GET /exports` lists export artifacts by organization and optional workspace.
- `GET /exports/:exportId` reads one export artifact.
- `POST /exports/:exportId/complete` and `POST /exports/:exportId/fail` are
  internal harness/testing rails for explicit lifecycle transitions.

The API adapter must stay thin. It validates transport input, checks
organization access from the API key actor, delegates to `packages/exports`, and
serializes JSON responses. It must not own renderers, storage provider behavior,
or export persistence. `packages/api/src/modules/exports/source-resources.ts`
composes narrow Evidence, Documents, and Agents owner readers for both HTTP and
registered-tool service construction.

## Actions And Journey

`src/actions.ts` declares the public export capabilities:

- `exports.create`;
- `exports.complete`;
- `exports.fail`;
- `exports.get`;
- `exports.list`.

Root `pnpm actions:check` reverse-checks the `Exports` OpenAPI tag, so new
export API operations must be represented in the action manifest before they can
drift into hidden product behavior.

`packages/journeys` includes `exports.markdown`, an API-live proof path that
creates document/evidence source state, renders a Markdown export, verifies the
export row, verifies the linked storage object, and checks audit events. Export
and agent-export journeys also substitute foreign Evidence and Agent source IDs
and prove no export, export audit, or export storage state is created.

## Proof Path

The first end-to-end proof should be:

```txt
create org/workspace
  -> create document/evidence source
  -> render Markdown export
  -> store export artifact bytes through packages/storage
  -> complete export artifact
  -> verify export row, storage object, and audit events
```

## Graduation Checklist

- DB schema and Drizzle repository exist.
- Lifecycle transactions cover required audit writes.
- JSON and Markdown renderers are deterministic.
- Storage-backed completion links to a managed storage object.
- API and journey visibility exist.
- Actions manifest entries cover public capabilities.
- `pnpm workspace:check`, `pnpm architecture:check`, `pnpm actions:check`,
  package tests, and package typecheck pass.
