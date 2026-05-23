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
- HTTP routes, CLI commands, or app process wiring.

Product packages should prepare the export payload and choose the customer
meaning. This package stores and tracks the produced artifact.

## Vocabulary

- Table name: `export_artifact`
- Route prefix: `/exports`
- Formats: `json`, `markdown`
- Statuses: `pending`, `completed`, `failed`
- Required audit events, once audit integration lands:
  - `export.created`
  - `export.completed`
  - `export.failed`

## Current Slice

The package now exposes the core lifecycle:

- `createExportEffect` creates a pending export artifact record.
- `completeExportEffect` marks a pending export completed and links the stored
  artifact object.
- `failExportEffect` marks a pending export failed with a sanitized error
  summary.
- `getExportEffect` reads one export artifact by organization scope.
- `listExportsEffect` lists export artifacts by organization and optional
  workspace scope.

The default service uses the Drizzle repository and lifecycle transaction
runner. Create, complete, and fail transitions commit the export row and required
audit event together. Renderer contracts, byte upload orchestration, API routes,
action manifests, and journeys come in later slices.

## Transaction Matrix

Fill this in before making a lifecycle transition durable enough to require
all-or-nothing audit. Keep each row focused on one authoritative product state
transition.

| State Transition | Service Method | Mode | Atomic Writes | External Work Outside Transaction | Tests |
| --- | --- | --- | --- | --- | --- |
| Create export artifact | `createExportEffect` | transactional | `export_artifact`, `audit_event` | none | unit + integration |
| Complete export artifact | `completeExportEffect` | transactional | `export_artifact`, `audit_event` | rendering and storage upload | unit + integration |
| Fail export artifact | `failExportEffect` | transactional | `export_artifact`, `audit_event` | failed render/storage/provider work | unit |
| Read export artifact | `getExportEffect` | read-only | none | none | unit |
| List export artifacts | `listExportsEffect` | read-only | none | none | unit + integration |

Mode values: `transactional`, `fail-loud/non-atomic`, `external-work-only`, or
`read-only`.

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
