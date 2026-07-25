# Artifact Workflow Kernel

This template is intended to support artifact-heavy, AI-assisted SaaS products
without turning the template itself into a finished vertical product.

The kernel should provide the reusable machinery that product repositories use
to build workflows over customer artifacts:

```text
auth + db + api + harness
  -> storage
  -> audit
  -> documents
  -> ai
  -> chat
  -> agents
  -> evals
  -> evidence
  -> connectors
  -> exports
```

The template should encode structure, safety, testability, and replayability.
It should not encode SEC-1, GOV-2, ACC-1, or any other product's business
logic directly.

## Product Proof Path

The first generic proof path should be small and reusable:

```text
fixture connector imports text or CSV
  -> documents creates a document, version, parse run, and chunks
  -> audit records lifecycle events
  -> ai fake or recorded provider produces structured output
  -> evidence attaches a citation to a claim
  -> eval checks citation and workflow state
  -> export emits JSON or Markdown
```

This proves the template kernel without overfitting to one product category.
Vertical products should compose these primitives outside the template.

## Package Order

### Phase 1: Audit

Build `packages/audit` first. Audit is the timeline that makes later document,
AI, workflow, and export behavior inspectable.

Minimum slice:

- `audit_event` table.
- Effect-backed service and Drizzle repository.
- actor, resource, action, outcome, correlation, request, and workflow fields.
- redacted metadata helper.
- `recordAuditEventEffect`, `listAuditEventsEffect`, and
  `getResourceTimelineEffect`.
- unit tests and repository integration tests.

Audit is not the product state store. Product tables store current state; audit
stores append-only history.

Current reference: `packages/audit` owns the audit service, repository,
metadata redaction, and tests. `packages/workspaces` transactionally commits
local workspace/outbox changes and executes required workspace audit fail-loud
inside its lifecycle runner. The current default audit service is external to
that local transaction unless a custom runner binds it to the same executor.
Queue publishing stays after the local commit. See `docs/harness/audit.md` for
the durable audit contract and transaction boundary.

### Phase 2: Documents

Build `packages/documents` around artifact records, versions, parse runs,
chunks, and source spans.

Current reference: `packages/documents` now owns the durable document service,
repository boundary, parser boundary, memory test helpers, audit integration,
deterministic text-family parsers, and generic AI extraction parser seam.
`packages/api/src/modules/documents` exposes the first agent-visible HTTP paths
for creating pasted-text documents, creating text versions, creating
upload-backed text, Markdown, and CSV versions through storage, parsing pasted
or uploaded text-family content, and listing chunks.

Implemented baseline:

- document, document version, parse run, chunk, and source-span tables;
- Effect-backed documents service and Drizzle repository;
- deterministic memory repository and fake parser for tests;
- parser interface and parse-result validation;
- deterministic plain text, Markdown, and CSV parsers;
- fake-first AI extraction parser that records `ai_generations` through
  `packages/ai`;
- audit events for document creation, version creation, parse start, parse
  completion, and parse failure;
- organization-scoped API visibility for pasted-text and upload-backed
  text-family lifecycles;
- action declarations for upload-native document capabilities;
- cross-package journeys proving organization/workspace setup, document
  creation, storage-backed plain text and Markdown upload, upload-backed version
  creation, uploaded-text parsing, chunk verification, and document audit
  events.

Still future work:

- browser upload UX on top of the reserve/finalize API path;
- connector-backed source registration;
- PDF, image, and real OCR parsers;
- parser artifact storage for large intermediate outputs;
- CLI or SDK exposure for upload-backed document flows if product workflows need
  them.

Documents should not decide product meaning. They make artifacts reliable,
versioned, parseable, and citeable.

### Phase 3: AI

Build `packages/ai` as the sanctioned AI operation layer.

This package is not only for fake data. Fake mode is the deterministic adapter
that makes tests and agent development reliable. The package itself should own
typed, replayable, measurable AI I/O for product workflows.

Initial operation families:

- structured object generation;
- text generation;
- classification;
- extraction;
- OCR and vision extraction;
- embeddings or retrieval helpers when evidence work needs them.

Minimum slice:

- provider interface.
- fake provider.
- recorded provider.
- live provider adapter pattern.
- prompt registry primitives.
- schema validation for structured outputs.
- model profile selection.
- operation metadata table.
- artifact recording for large input/output/raw provider payloads.
- redaction hooks.
- audit events for product-visible model operations.
- unit tests and deterministic integration tests.

Product prompts should live in product packages. Product packages own
product-specific prompt ids, prompt versions, prompt text, prompt rendering, and
product outputs. `packages/ai` owns execution, validation, recording, provider
boundaries, and replay seams.

Current baseline: `packages/ai` owns the package shell, AI runtime mode
contract, operation vocabulary, typed errors, Effect service, fake provider,
Vercel AI Gateway live provider, and testing fixtures. `packages/db` owns the
first `ai_generations` ledger table for text and object generation tracking.
`packages/documents` is the first package consumer: its AI extraction parser
calls `AiService`, records a generation, and returns chunks to the document
parse-run lifecycle.
See `docs/harness/ai.md` for the durable AI package contract.

### Phase 3b: Chat And Agents

Build chat and agents as adjacent primitives after the AI package boundary is
stable enough for streaming.

`packages/chat` should own durable AI-facing chats: immutable committed
messages, stream state, attachments, citations, and transcript reconstruction.

`packages/agents` should own durable delegated work: reusable agent profiles,
run ledgers, permission snapshots, steps, tool/action invocations, approvals,
and artifacts.

The intended final model is that every assistant turn is backed by an agent
run, even when the turn is a simple reply. Chat stores the transcript; agents
store the execution; AI stores provider/model execution metadata.

See `docs/ai/README.md` for the detailed design direction.

### Phase 4: Evals

Build `packages/evals` as a first-class package, not as incidental test files.

Only deterministic fake and recorded evals should run in the normal verification
path. Live-provider evals should be opt-in.

Minimum slice:

- eval case schema.
- eval runner service.
- fake/recorded fixture loading.
- assertion helpers for workflow state, citations, and unsupported outputs.
- root command integration once deterministic.

### Phase 5: Evidence

Build `packages/evidence` after documents and AI have useful state.

Evidence should link claims, outputs, source spans, document chunks, and support
status. It should not own document parsing or model execution.

The first useful slice is a durable claim and citation ledger:

- `evidence_claim` for organization-scoped statements that need support;
- `evidence_citation` for links to document chunks and optional source spans;
- support states such as `unassessed`, `supported`, `partially_supported`,
  `unsupported`, and `contradicted`;
- citation relations such as `supports`, `contradicts`, and `related`;
- audit events for claim creation, citation attachment, and support-status
  changes.

Evidence should not decide SEC-1, GOV-2, ACC-1, or other product semantics.
Product packages create product-specific claims and compose evidence. See
`docs/harness/evidence.md` for the durable contract.

### Phase 6: Connectors

`packages/connectors` now owns the stage-6 connector loop: connections, sync
jobs, cursors, external resources, fetched artifacts, storage/document
materialization, audit, repositories, transactions, DB schema, deterministic
mock provider, Google Drive provider alpha, provider-backed service workflows,
thin API/CLI surfaces, action manifest entries, selective hardening, and the
`connectors.mock-materialization-evidence` journey. See
`docs/harness/connectors.md` for the connector boundary, target package shape,
lifecycle vocabulary, and staged implementation plan.

Provider adapters must not mutate documents or evidence directly. The first
full proof path should use the mock provider before any opt-in live Google
Drive checks:

```text
mock external file
  -> connector external resource
  -> fetched external artifact
  -> storage object
  -> connector document version
  -> parsed chunks
  -> evidence citation
```

### Phase 7: Exports

Build `packages/exports` as the stored, auditable artifact output layer.

Exports should turn durable product state into reproducible customer-facing
artifacts without absorbing product semantics. SEC-1 questionnaire packets,
GOV-2 proposal matrices, ACC-1 exception reports, and similar deliverables
belong in product packages. The exports package owns lifecycle records,
deterministic renderers, storage linkage, audit events, action declarations,
and the API-visible artifact read model.

Current baseline:

- `export_artifact` table with JSON/Markdown format vocabulary and
  pending/completed/failed status vocabulary;
- Effect-backed service, Drizzle repository, memory repository, and typed
  errors;
- lifecycle transactions for create, complete, and fail audit writes;
- pure JSON and Markdown renderer contracts with checksum and byte-size
  calculation;
- storage-orchestrated `renderAndStoreExportEffect`;
- organization-scoped API routes for create/get/list/complete/fail;
- action declarations for export capabilities with reverse OpenAPI coverage;
- an API-live journey proving document/evidence source creation, Markdown
  export generation, storage object verification, and export audit events.

Still future work:

- signed download URL policy;
- CLI or SDK exposure when product workflows need it;
- XLSX, CSV, DOCX, PDF, HTML, ZIP, or richer packet renderers;
- product-specific export builders;
- outbox-backed reliable cleanup or notification fan-out.

See `docs/harness/exports.md` for the durable exports contract.

## AI Operation Rows

Every model call made through `packages/ai` should create a durable operation
row. The row does not need to store large payloads directly, but it should store
enough metadata to explain, replay, debug, cost, and evaluate the call.

Prefer a broad name such as `ai_operation` or `ai_run` over `ai_generation` if
the package will support OCR, extraction, embeddings, and classification. Not
every operation is a generation in the narrow sense.

The row should capture:

- organization id;
- workflow run id or correlation id when available;
- operation type;
- prompt id and version when prompt-backed;
- model profile;
- provider and model;
- mode: fake, recorded, or live;
- idempotency key;
- input hash and output hash;
- status: pending, completed, or failed;
- latency;
- token or unit usage when available;
- estimated cost when available;
- redacted error summary;
- created and completed timestamps.

Reasons this should be mandatory:

- replay depends on stable input/output identity;
- evals need to know which prompt, model, and mode produced an output;
- audit needs a durable resource id to reference;
- cost and usage controls need complete coverage;
- debugging model behavior without call metadata becomes guesswork;
- generated product outputs need provenance.

The exception is pure unit tests that provide an in-memory repository or fake
runtime. The production service path should not perform unrecorded model calls.

## AI Artifacts And Storage

Large or sensitive AI payloads should not be stored directly in the operation
row. Store hashes and metadata in the database, and store large artifacts
through storage.

The core question is coupling: should `packages/ai` depend directly on
`packages/storage`, or accept a storage adapter?

Use both ideas, with a clear seam:

```text
packages/ai service
  -> AiArtifactStore interface
  -> default storage-backed adapter
  -> packages/storage service
  -> Vercel Blob provider
```

The AI service should depend on an `AiArtifactStore` interface so tests and
recorded mode can run without Blob. The repository and service should own AI
domain records such as `ai_operation` and `ai_operation_artifact`.

The storage-backed adapter can import `packages/storage` and implement the
artifact store. That keeps the default product path integrated while preserving
a test seam.

This mirrors the database pattern:

- `packages/db` owns table declarations and the database client;
- each behavior package owns its repository queries and domain transactions;
- `packages/storage` owns generic object metadata and Blob operations;
- each behavior package owns its artifact references, keys, and semantics.

Example:

```text
storage_object
  id = obj_123
  object_key = orgs/org_1/ai/run_456/input.json
  owner_type = system
  organization_id = org_1

ai_operation_artifact
  id = aiart_789
  operation_id = airun_456
  storage_object_id = obj_123
  artifact_type = input
  checksum_sha256 = ...
  redaction_level = standard
```

`packages/ai` should not list Blob objects or treat storage as the source of
truth. It should query `ai_operation_artifact` and use storage objects by id.

## Audit Requirement

Product-visible document parses and AI operations should emit audit events.

Audit should capture enough to rebuild the lifecycle timeline of a workflow:

- document uploaded;
- document parsed;
- AI operation started;
- AI operation completed or failed;
- evidence attached;
- export created.

Audit should not be treated as full event sourcing on day one. Product tables
remain the source of current state. Audit provides durable history,
correlation, and accountability.

## Completion Bar

Every new kernel package should meet this bar before being treated as a real
template primitive:

- database schema exists when the package owns state;
- Effect-backed service exists;
- repository exists for package-owned database queries;
- fake adapter exists for provider or parser behavior;
- typed errors exist;
- unit tests exist;
- repository or integration tests exist for persisted state;
- one API, CLI, workflow, or harness-visible path exists when useful;
- audit events are emitted for product-visible lifecycle transitions;
- local `AGENTS.md` exists when the package becomes a durable boundary;
- docs explain what belongs in the package and what must stay in product code.

## Non-Goals

Do not build these into the template kernel:

- SEC-1 answer logic;
- GOV-2 proposal semantics;
- ACC-1 finance exception rules;
- autonomous agent planning;
- broad connector marketplace behavior;
- large live-model orchestration before fake and recorded modes are reliable;
- exports that do not have a proven product need.

The template should make those products easy to build, test, and audit. It
should not become those products.
