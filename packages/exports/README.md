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

The default service uses the Drizzle repository and lifecycle transaction
runner. Create, complete, and fail transitions commit the export row and
required audit event together.

Database-mode completion uses the Storage-owned
`createExportCompletionStorageObjectEligibilityPredicate` inside the guarded
Export update. Storage owns organization, availability, export-purpose,
byte-size, and checksum eligibility; Exports owns the single
`pending -> completed` mutation and required audit event. The predicate accepts
the active transaction executor and performs no provider IO, so validation does
not create a check-then-write race.

## First Use: Provider-Free Direct Mode

```ts
import { assert, it } from "@effect/vitest"
import { createAuditTestHarness } from "@repo/audit/testing"
import {
  createExportsService,
  createMarkdownExportRenderer,
  createMemoryExportsRepository,
  exportAuditActions,
  type ExportAccessAuthorizationInput,
} from "@repo/exports"
import { createFakeExportStorageService } from "@repo/exports/testing"
import { Effect } from "effect"

it.effect("renders and stores an export without provider credentials", () =>
  Effect.gen(function* () {
    const organizationId = "org_exports_first_use"
    const repository = createMemoryExportsRepository()
    const { auditService } = createAuditTestHarness()
    const authorization = {
      actor: {
        apiKeyId: "key_exports_first_use",
        configId: "org_test",
        environment: "test",
        organizationId,
        type: "api_key",
      },
      permissionGrants: [
        {
          permissions: ["create", "read", "update"],
          resource: "export_artifact",
        },
      ],
    } satisfies ExportAccessAuthorizationInput
    const service = createExportsService({
      audit: auditService,
      createId: () => "export_artifact_first_use",
      getRepository: () => repository,
      persistenceMode: "direct",
      storage: createFakeExportStorageService(),
    })

    const completed = yield* service.renderAndStoreExportEffect({
      authorization,
      organizationId,
      renderer: createMarkdownExportRenderer(),
      rendererInput: {
        body: "Customer data is encrypted at rest.",
        title: "Evidence Packet",
      },
      sourceResource: {
        id: "source_first_use",
        type: "example_source",
      },
      title: "Evidence Packet",
    })
    const persisted = yield* repository.getExportArtifactEffect({
      exportArtifactId: completed.id,
      organizationId,
    })
    const auditEvents = yield* auditService.listAuditEventsEffect({
      organizationId,
    })

    assert.strictEqual(completed.status, "completed")
    assert.strictEqual(persisted?.storageObjectId, completed.storageObjectId)
    assert.deepStrictEqual(
      auditEvents.map((event) => event.action).sort(),
      [exportAuditActions.completed, exportAuditActions.created].sort()
    )
  })
)
```

The calling test owns Effect execution at the `it.effect` edge. The captured
Exports and Audit memory stores remain stable for the service lifetime, and
the fake Export Storage service performs no provider or network work. This
recipe needs no database or provider credentials. Direct mode is intentionally
fail-loud/non-atomic; use database mode when Exports and required Audit must
commit or roll back together. The `example_source` type is opaque descriptive
lineage; recognized source types require their owner reader as described above.

## Persistence Composition

| Mode | Construction Contract | Lifecycle Guarantee | Root And External Work |
| --- | --- | --- | --- |
| `database` (default or explicit) | Use `createExportsService()` or select `"database"`. Do not supply `audit`, `getRepository`, or a lifecycle runner. Mode-neutral options such as Storage and source validation remain injectable. | The Drizzle Export repository and required Audit repository share one transaction executor. Each create, complete, or fail transition commits or rolls back its Export row and Audit event together. | Root reads use the default repository. Source validation, rendering, Storage provider work, and completion-failure cleanup remain outside lifecycle callbacks. |
| `direct` | Select `"direct"` explicitly. A standalone Audit service and Export repository resolver are optional; a lifecycle runner is rejected. | No lifecycle transaction opens. Failures remain typed and loud, but an Export row or completed Storage link written before required Audit fails may remain. | Every repository resolution must observe one stable logical Export store. Rendering, Storage provider work, and cleanup remain outside the direct callback. |
| `custom-transaction` | Select `"custom-transaction"` and supply both `getRepository` and `runLifecycleTransactionEffect`. Do not supply standalone Audit. | The runner supplies transaction-scoped Audit and the narrowed Export lifecycle repository. The caller owns, tests, and documents any atomicity claim. | The root resolver must reflect the same logical Export store as the runner for authorization, reads, and cleanup. Rendering and Storage provider work remain outside the runner. |

Stable logical alignment does not require the resolver and runner to return the
same JavaScript object. They may return different adapters over the same
database or durable store. Do not create a fresh memory repository on each
resolution: pre-callback authorization, lifecycle writes, later reads, and
completion cleanup would observe disconnected state.

The custom runner callback receives required Audit plus only the Export
repository operations needed to create, read, complete, fail, and verify
workspace ownership. Cleanup-request persistence, renderers, source validators,
and the Storage service are not callback dependencies. After an uploaded
artifact fails to complete, Exports resolves the full root repository outside
the callback, checks whether completion actually committed, persists the
idempotent cleanup request when needed, and dispatches Storage deletion.

The Storage-owned SQL eligibility predicate is the narrow exception to the
“Storage stays outside” rule. The Drizzle Export repository embeds that pure
predicate in the guarded completion update using the active transaction
executor. It performs no provider IO and prevents a check-then-write race;
Storage reserve, upload, read, and delete effects never enter the lifecycle
runner.

## Transaction Matrix

Keep each row focused on one authoritative product state transition.

| State Transition | Service Method | Persistence Guarantee | Lifecycle Callback | Work Outside Callback | Tests |
| --- | --- | --- | --- | --- | --- |
| Create export artifact | `createExportEffect` | `database`: owner-atomic Export + Audit; `direct`: fail-loud/non-atomic; `custom-transaction`: caller-owned guarantee | Workspace ownership, Export insert, required `export.created` Audit | Access and source-resource validation | unit + integration |
| Render and store export | `renderAndStoreExportEffect` | Orchestration across separate create and complete/fail callbacks; never one long transaction | Delegates to the selected mode for each lifecycle transition | Rendering, Storage reserve, Storage upload | unit |
| Complete export artifact | `completeExportEffect` | `database`: owner-atomic Export + Audit; `direct`: fail-loud/non-atomic; `custom-transaction`: caller-owned guarantee | Transaction-scoped read/status check, Export update, required `export.completed` Audit; the Drizzle adapter embeds the pure Storage SQL predicate | Public-entry lookup and access; rendering and Storage upload already completed | unit + integration |
| Fail export artifact | `failExportEffect` | `database`: owner-atomic Export + Audit; `direct`: fail-loud/non-atomic; `custom-transaction`: caller-owned guarantee | Transaction-scoped read/status check, Export update, required `export.failed` Audit | Public-entry lookup and access; failed render or Storage work already ended | unit + integration |
| Request uploaded Storage cleanup | `renderAndStoreExportEffect` completion-failure compensation | Fail-loud/non-atomic root persistence in every mode | None | Root completion check, `export_storage_cleanup_request`, Storage delete, cleanup status update | unit + integration |
| Read export artifact | `getExportEffect` | Read-only through the selected root repository | None | Access and root read | unit |
| List export artifacts | `listExportsEffect` | Read-only through the selected root repository | None | Access and root list | unit + integration |

`database`, `direct`, and `custom-transaction` are constructor persistence
modes. Orchestration, read-only behavior, and cleanup compensation are
transition classifications, not additional constructor modes.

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
completion lifecycle callback only commits the export row and Audit event.

`renderAndStoreExportEffect` is the package-owned orchestration helper for this
sequence:

```txt
create pending export
  -> render outside transaction
  -> reserve storage object
  -> upload bytes
  -> complete export through the selected lifecycle mode
```

If rendering or storage fails after creation, the helper marks the export failed
and returns the original render/storage failure. The failed transition is also
audited through the selected lifecycle mode.

If storage upload succeeds but the completion lifecycle callback fails, the helper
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
