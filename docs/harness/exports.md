# Exports Standard

`packages/exports` turns durable product state into stored, auditable,
reproducible customer-facing artifacts.

Exports are not report semantics. Product packages decide what an answer packet,
compliance matrix, questionnaire response, exception report, or customer summary
means. The exports package owns the artifact lifecycle, deterministic rendering
contract, storage linkage, audit events, and API-visible read model.

## Package Boundary

`packages/exports` owns:

- export artifact lifecycle records;
- export format and status vocabulary;
- generic source-resource pointers;
- JSON and Markdown renderer contracts;
- storage object linkage for completed artifacts;
- exports-specific typed errors;
- package-local audit action names and recorders;
- package-local repository queries and lifecycle transactions;
- package-local test builders, factories, and storage fakes.

It does not own:

- document parsing;
- evidence support scoring;
- AI prompt execution;
- SEC-1, GOV-2, ACC-1, or other product-specific report structure;
- XLSX, DOCX, PDF, CSV, HTML, or sharing behavior until a product needs it;
- download URL policy;
- CLI commands or app process wiring.

Product packages should prepare payloads and choose renderer inputs. Exports
should store and track the produced artifact.

## Vocabulary

Use this language consistently:

- `export artifact`: the durable row describing a produced customer-facing
  artifact.
- `sourceResource`: a generic pointer to the product object being exported.
- `format`: the output format, currently `json` or `markdown`.
- `renderer`: a pure function boundary that turns product input into bytes.
- `storageObjectId`: the managed storage object that owns completed bytes.

The current statuses are:

- `pending`: export row exists but has not completed or failed.
- `completed`: rendered bytes were stored and linked.
- `failed`: rendering, storage, or explicit failure handling marked the export
  terminally failed.

## Data Model

The durable table is `export_artifact`.

It stores:

- id;
- organization id;
- optional workspace id;
- optional created-by user id;
- source resource type and id;
- format;
- status;
- title;
- file name;
- MIME type;
- storage object id when completed;
- SHA-256 checksum when completed;
- byte size when completed;
- metadata JSON;
- error code and message when failed;
- lifecycle timestamps.

The export row is the source of truth. Storage holds bytes, not product
lifecycle state.

## Renderer Boundary

Renderers must stay pure. They may normalize input, compute output bytes,
determine MIME type, compute UTF-8 byte size, and compute SHA-256 checksum.
They must not call databases, storage, APIs, providers, queues, workflows, AI,
or product services.

Current renderers:

- `createJsonExportRenderer`: stable key-sorted pretty JSON with a trailing
  newline.
- `createMarkdownExportRenderer`: title/body Markdown with a trailing newline.

Renderer failures use `ExportRenderError` and should be safe to expose as a
sanitized product failure summary. Raw prompts, raw provider responses, secrets,
and sensitive source documents should not be copied into error messages.

## Service Lifecycle

Use `createExportsService` for package behavior:

- `createExportEffect`: create a pending export row and record `export.created`.
- `renderAndStoreExportEffect`: create the row, render bytes, reserve and upload
  a storage object, then complete the export.
- `completeExportEffect`: link a stored object, checksum, byte size, and record
  `export.completed`.
- `failExportEffect`: mark a pending export failed and record `export.failed`.
- `getExportEffect`: authorize `exports.get`, then read one export by
  organization.
- `listExportsEffect`: authorize `exports.list`, then list exports by
  organization and optional workspace.

Package services must authorize their matching action before durable reads,
writes, audit, storage, or lifecycle transactions. Pass an explicit access
authorization context with an access actor and permission facts derived from
the authenticated caller. Do not reuse `AuditActor` for this; audit actors
intentionally omit authorization scope and permission facts.

Repository calls are implementation details. API adapters, product packages,
workflows, and journeys should call the service unless they are testing
repository behavior directly.

### Source-resource ownership

`createExportEffect` authorizes `exports.create`, then validates a recognized
source resource before opening the export/audit transaction. The structural
validator in `packages/exports` recognizes `evidence_claim`, `document`,
`agent_run`, and `agent_artifact`; application composition in
`packages/api/src/modules/exports/source-resources.ts` supplies narrow readers
from the owning packages. Missing resources, other-organization resources, and
workspace mismatches share the non-disclosing
`ExportSourceResourceNotFoundError`. Reader or composition failures use
`ExportSourceResourceValidationError` and fail closed.

Other source-resource types remain descriptive lineage. The validator must not
dispatch them to an owner reader until this contract names their owner and adds
matching denial proof. A rejected recognized source must create no export row,
audit event, rendered bytes, or storage object; the API route and registered
export tool use the same service boundary.

## Storage Integration

Completed exports must reference a managed storage object. The storage object is
reserved and uploaded through `packages/storage`; exports does not write Blob
bytes directly.

The public completion rail embeds Storage's
`createExportCompletionStorageObjectEligibilityPredicate` in the same guarded
Export update. Storage therefore owns the mutable eligibility semantics:
organization, `available` status, `export` purpose, byte size, and checksum.
Exports owns the `pending -> completed` transition and required audit event and
does not import or interpret `storage_object` lifecycle fields.

The high-level flow is:

```text
create pending export
  -> render outside transaction
  -> reserve storage object
  -> upload bytes
  -> complete export transactionally
```

If rendering or storage fails after creation, `renderAndStoreExportEffect`
marks the pending export failed and returns the original typed failure.

Storage writes are not inside database transactions. This is deliberate:
provider calls cannot be rolled back by Postgres. The authoritative DB state and
required audit writes are transactional. If storage upload succeeds but the
final export completion transaction fails, the service must attempt a
compensating storage cleanup so available bytes do not remain orphaned without
a linked completed export. Exports owns the durable
`export_storage_cleanup_request` table for this compensation. The completion
failure still fails loudly, but the cleanup request is persisted with an
idempotency key before provider byte deletion is attempted. Successful deletion
marks the request `completed`; delete failures mark it `retryable` with a next
attempt time so a later dispatcher can resume from product state.

## Audit Integration

Product-visible export lifecycle transitions emit required audit events:

- `export.created`
- `export.completed`
- `export.failed`

Audit writes are required and fail loudly. On the default DB-backed path,
`createExportEffect`, `completeExportEffect`, and `failExportEffect` commit the
export row and audit event in one short transaction.

Audit metadata should contain ids, format, status, file name, MIME type, byte
size, checksum, source-resource identifiers, storage object id, and workspace
id. Do not store raw exported bodies, raw document chunks, raw prompts, model
responses, or secrets in audit metadata.

## Transaction Matrix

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

Transaction runners belong in `packages/exports/src/service/transactions/`.
Repositories stay boring and must not decide transaction policy.

## API Visibility

`packages/api/src/modules/exports` exposes the minimal HTTP path under
`/exports`:

- `POST /exports`
- `GET /exports`
- `GET /exports/{exportId}`
- `POST /exports/{exportId}/complete`
- `POST /exports/{exportId}/fail`

`POST /exports` is the primary v1 path. It accepts generic JSON or Markdown
input, derives the access actor from the API key context, delegates to
`renderAndStoreExportEffect`, verifies recognized source resources through the
composed owner readers, and returns the completed artifact row.

The complete and fail routes are internal harness/testing rails for explicit
lifecycle transitions. Do not expand them into broad export administration
behavior until a product route needs that behavior.

The API adapter must stay organization-scoped, require API-key auth, serialize
package records into stable wire shapes, and keep rendering, storage, and
persistence inside `packages/exports`.

## Actions And Journeys

`packages/exports/src/actions.ts` declares:

- `exports.create`
- `exports.complete`
- `exports.fail`
- `exports.get`
- `exports.list`

Root `pnpm actions:check` reverse-checks the `Exports` OpenAPI tag, so export
API operations must stay represented in the action manifest.

`packages/journeys/src/journeys/exports.e2e.test.ts` proves the first no-UI
path and rejects a substituted foreign Evidence claim before export side
effects. `packages/journeys/src/journeys/agent-export.e2e.test.ts` proves the
registered tool accepts its owning run and rejects a substituted foreign Agent
run through the same validator.

```text
create org/workspace
  -> create document/evidence source
  -> create Markdown export
  -> verify export row
  -> verify storage object
  -> verify audit events
```

The journey requires live storage configuration because it intentionally writes
bytes through the storage-backed path.

## Testing Expectations

Exports tests should cover:

- renderer determinism for JSON and Markdown;
- typed renderer failures;
- service behavior using memory repositories and fake storage;
- required audit writes and fail-loud audit behavior;
- durable cleanup request creation when completion fails after storage upload;
- no cleanup request for completed exports;
- DB-backed transaction guardrails for create, complete, and fail;
- DB-backed cleanup request persistence, retry, and completion transitions;
- repository integration tests for status transitions and list/get behavior;
- vocabulary drift tests for format and status constants;
- API route tests for create, get, list, complete, fail, authorization, and
  error mapping;
- recognized source-resource owner dispatch, fail-closed composition,
  organization/workspace mismatch denial, and no-side-effect ordering;
- action manifest coverage for every public export API operation;
- journey coverage for the storage-backed Markdown export path and foreign
  source substitution through both API and tool entry points.

## Future Work

Defer these until a product needs them:

- signed download URL policy;
- customer-visible delete/share behavior;
- direct CLI or SDK commands;
- XLSX, CSV, DOCX, PDF, HTML, and ZIP renderers;
- product-specific export packet builders;
- outbox-backed reliable cleanup or notification fan-out.
