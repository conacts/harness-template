# Documents Standard

`packages/documents` owns durable artifact records for product workflows. It is
the system of record for documents, immutable document versions, parse runs,
chunks, and source spans.

Documents should not decide product meaning. SEC-1 questionnaires, GOV-2
proposals, evidence answers, and customer-specific semantics belong in product
packages. Documents makes uploaded, imported, generated, or pasted artifacts
reliable, versioned, parseable, and citeable.

## Package Boundary

`packages/documents` owns:

- document lifecycle contracts;
- document, version, parse-run, chunk, and source-span repositories;
- document-specific typed errors;
- parser boundaries and parser implementations;
- package-local memory repositories and parser helpers for tests.

It does not own:

- raw Blob writes;
- product-specific interpretations of document content;
- AI extraction prompts;
- evidence support decisions;
- export formats.

`packages/db` owns the table declarations and DB client. `packages/documents`
owns document behavior and persistence queries. `packages/storage` owns object
metadata and byte-provider operations. A document version may reference a
`storage_object`, but document version state remains owned by documents.

`packages/api/src/modules/documents` owns the first HTTP adapter for this
package. That module should stay thin and must not reimplement document
repositories or parser behavior.

### Public Entry Points

`@repo/documents/core` is the provider-free lifecycle entry point. It owns the
document, version, parse-run, chunk, and source-span contracts; lifecycle
service and errors; repository surface; and deterministic plain-text,
Markdown, CSV, and storage-backed text parser behavior. Its Storage dependency
is `@repo/storage/core`, so importing or composing it does not evaluate Blob or
AI environment.

`@repo/documents/parsers/ai-extraction` is the explicit optional AI adapter.
An injected `AiService` keeps tests and specialized runtimes deterministic.
Without injection, the adapter resolves the default `@repo/ai` service only
when parsing begins; invalid AI configuration remains fail-loud at that
selection boundary. The root `@repo/documents` barrel preserves its pre-1.0
exports without eagerly loading the AI runtime.

`@repo/documents/citation-source` remains the narrow relationship-key reader
for Evidence. Provider-free lifecycle consumers must not broaden that citation
contract or route Evidence through the root barrel.

## Data Model

The foundational tables are:

- `document`: the durable artifact record scoped to an organization.
- `document_version`: immutable source versions of a document.
- `document_parse_run`: one parser attempt against one version.
- `document_chunk`: normalized text chunks produced by a parse run.
- `document_source_span`: citeable source positions for chunks.

Versions and chunks should be treated as append-oriented records. Prefer adding
new versions or parse runs over mutating historical content.

The current document source types are intentionally generic:

- `fixture`: deterministic seed or test artifacts.
- `pasted_text`: source text submitted directly through an adapter.
- `upload`: user or system uploaded files.
- `connector`: files imported from an external system.
- `generated`: artifacts produced by the application.

The current durable statuses are:

- document: `active`, `archived`, `deleted`.
- document version: `pending`, `available`, `failed`, `deleted`.
- parse run: `pending`, `running`, `completed`, `failed`.

## Storage Boundary

Do not store large raw document content directly in document rows. Raw uploads,
generated files, and large parser artifacts should use `packages/storage` and
be referenced by id.

Pasted text is the one current visibility path that has no storage object yet.
For that path, the version row stores byte size and SHA-256 checksum only. The
parse adapter must receive the source text again and verify the checksum before
writing parse runs, chunks, or source spans.

Storage-backed document versions are created through
`createStorageBackedDocumentVersionEffect`. That method validates the storage
object through `packages/storage`, requires organization ownership for the same
organization as the document, requires the object to be `available`, and copies
content type, byte size, checksum, filename, and storage object id into an
immutable document version. It allows `sourceType: "upload"` and
`sourceType: "connector"`; upload-specific helpers delegate to it.

The storage-backed parse path is text-family only. Use
`parseStorageBackedTextDocumentVersionEffect` to parse an upload- or
connector-backed version whose content type resolves to `text/plain`, Markdown,
or CSV. The method selects the parser from the version content type, starts a
parse run, reads text through the owner-scoped storage service, persists chunks
and source spans, and marks the run failed if storage read or parser execution
fails after the run starts. Upload-specific parsing delegates to the same path.

Provider read/download helpers should stay provider-owned in
`packages/storage`, remain scoped by storage object ownership, and return typed
storage failures instead of leaking provider SDK errors. Do not add PDF, OCR, or
image upload parsing until a specific parser boundary needs it.

Chunks are product state, not raw file storage. It is acceptable for
`document_chunk.content_text` to store normalized text that downstream AI,
evidence, and eval packages need to query and cite.

## Parser Boundary

Parser behavior lives behind a small package-owned interface. The first
deterministic parsers are plain text, Markdown, and CSV. OCR, PDF, image, and
AI-backed parsers should plug into the same boundary later.

Parser implementations return structured parse results: chunks, source spans,
and typed failures. They should not write to the DB directly; the documents
service coordinates persistence.

The plain text parser intentionally uses boring rules:

- normalize CRLF and CR line endings to LF;
- split paragraphs on blank lines;
- trim only leading and trailing whitespace from each emitted chunk;
- split oversized paragraphs on whitespace when possible;
- emit `text_offset` source spans with offsets into the normalized parser
  input;
- validate parse results before they reach durable records.

The Markdown parser intentionally stays conservative:

- normalize CRLF and CR line endings to LF;
- split blocks on blank lines;
- remove common block syntax such as headings, block quotes, and list markers;
- normalize simple inline Markdown links, images, code spans, and emphasis;
- emit text-offset source spans pointing at the original normalized block.

The CSV parser is also deliberately small:

- parse one physical line per record;
- use the first non-empty row as headers when more than one row exists;
- emit one normalized header-labelled chunk per data row;
- support quoted commas and escaped quotes;
- fail loudly for unsupported unterminated quoted fields.

The AI extraction parser is the first AI-backed parser seam. It is published
through `@repo/documents/parsers/ai-extraction` and is intentionally generic
and fake-first:

- it calls `packages/ai` through an injected `AiService`;
- it records an `ai_generations` row through the AI service before returning
  parser chunks;
- it uses the stable prompt id `documents.ai_extraction` and prompt version
  `1`;
- it rejects source text above the package-level character cap before calling
  `packages/ai`; larger inputs need a chunked extraction path instead of one
  unbounded prompt;
- it emits one normalized extracted-text chunk with a source span covering the
  submitted parser input;
- it maps AI failures into `DocumentsParserError` so parse orchestrators can
  mark the document parse run failed.

This is not a real PDF/OCR implementation. It creates the seam where OCR,
image parsing, and structured extraction can later plug in without letting
document parsers write directly to document tables or import provider SDKs.

Tests that need deterministic parsing should use the fake parser from
`@repo/documents/testing`, not a product-specific parser stub.

The Documents import-boundary check runs source and built production-condition
subprocesses. It denies AI, Blob, and Storage root/provider imports while a
public `@repo/documents/core` service parses storage-backed Markdown through an
injected `@repo/storage/core` service. A separate explicit-adapter probe proves
malformed AI configuration is first evaluated when the AI parser is invoked.

If parser execution fails after a parse run has started, the orchestrating
adapter should call `failParseRunEffect`. Leaving a parse run in `running` after
an expected parser failure breaks audit visibility and future retry logic.

## Service Lifecycle

Use `createDocumentsService` for document lifecycle behavior:

- `createDocumentEffect`: create an organization-scoped document.
- `createDocumentVersionEffect`: append immutable non-upload source-version
  metadata.
- `createStorageBackedDocumentVersionEffect`: append immutable upload or
  connector source-version metadata after validating the storage object belongs
  to the document organization.
- `createUploadDocumentVersionEffect`: upload-specific wrapper around the
  storage-backed version helper.
- `getDocumentEffect`: read one document by organization and id.
- `getDocumentVersionEffect`: read one version by organization and id.
- `listDocumentsEffect`: list documents for an organization.
- `startParseRunEffect`: mark a parser attempt as running for an `available`
  document version.
- `completeParseRunEffect`: persist chunks/source spans and mark the run
  completed.
- `failParseRunEffect`: mark the run failed and record the failure audit event.
- `listDocumentChunksEffect`: list normalized chunks by version or parse run.
- `parseStorageBackedTextDocumentVersionEffect`: parse a storage-backed
  `text/plain`, Markdown, or CSV upload or connector version through the
  matching deterministic parser.
- `parseUploadedTextDocumentVersionEffect`: upload-specific wrapper around the
  storage-backed text parser.

Repository calls are implementation details. Consumers should call the service
unless they are testing repository behavior directly.

`getDocumentEffect` is also the Documents-owned resource reader for authorized
cross-package validators. Connector materialization uses it with the effective
organization before provider fetch, connector artifact persistence/audit, or
Storage work; missing and foreign identifiers intentionally produce the same
`DocumentsNotFoundError` without exposing a foreign record.

`createDocumentsCitationSourceReader` is published through the narrow
`@repo/documents/citation-source` entrypoint. It accepts a structural query
executor, projects only organization, document, version, chunk, and optional
source-span keys, and requires the complete parent chain. Evidence supplies its
lifecycle transaction executor so validation and citation/audit persistence
share the same short transaction without moving Documents queries or target
content into Evidence. The reader does not expose chunk text, hashes, token
counts, parse-run data, offsets, page metadata, span kinds, or document
lifecycle state.

The exported service is exhaustively described by
`documentServiceAccessClassifications`. Public lifecycle methods name the
document actions whose authorization they enforce. Their public input types
require authorization at compile time, while the runtime guard still fails
closed for malformed or untyped callers. Raw document, version, chunk,
source-span, list, and citation-validation reads are resource-reader ports
rather than standalone product actions; their caller must authorize the
enclosing API, Chat, workflow, or example operation and preserve organization
ownership. `checkHealthEffect` is an internal diagnostic port and must not
expose organization product state.

## Audit Integration

Product-visible document lifecycle transitions should emit audit events through
`packages/audit`:

- `document.created`
- `document.version.created`
- `document.parse.started`
- `document.parse.completed`
- `document.parse.failed`

Emit audit after the authoritative document state change succeeds and before
downstream fan-out. Audit should remain fail-loud. When a document lifecycle
transition needs all-or-nothing state and audit, use the package-local
transaction runner.

`packages/documents` currently emits:

- `document.created` after a document record is created.
- `document.version.created` after a document version is created.
- `document.parse.started` after a parse run is created.
- `document.parse.completed` after chunks/source spans are persisted and the
  parse run is marked completed.
- `document.parse.failed` after the parse run is marked failed.

Audit failures fail the service call. This means callers composing multiple
document lifecycle calls through Effect do not continue into downstream work
after audit fails.

## Transaction Semantics

Document lifecycle transitions are transaction-aware on the default DB-backed
path:

- `createDocumentEffect` creates the document row and writes
  `document.created` in one transaction.
- `createDocumentVersionEffect` appends an immutable text/fixture/generated
  version and writes `document.version.created` in one transaction.
- `createUploadDocumentVersionEffect` validates the available storage object
  outside the transaction, then appends the upload-backed immutable version and
  writes `document.version.created` in one transaction.
- `startParseRunEffect` creates the parse-run row and writes
  `document.parse.started` in one transaction.
- `completeParseRunEffect` inserts chunks/source spans, marks the run
  completed, and writes `document.parse.completed` in one transaction.
- `failParseRunEffect` marks the run failed and writes `document.parse.failed`
  in one transaction.

If a required document audit write fails, the matching document row,
document-version row, parse-run mutation, and chunk/source-span writes roll
back. Parser execution, storage reads/writes, AI calls, provider calls, queue
publishing, and workflow starts must stay outside these transactions. The
zero-option service factory selects `persistenceMode: "database"`. Custom
composition must explicitly select either `"custom-transaction"` with a
caller-owned `runLifecycleTransactionEffect` and stable root `getRepository`
resolver, or `"direct"` for non-atomic composition. The custom root resolver
must reflect the same logical Documents store as the callback repository so
reads cannot diverge from lifecycle writes. Merely providing a repository or
audit service must not silently change rollback semantics. Direct mode remains
useful for memory tests and deliberately non-atomic adapters, but writes
completed before a later failure may remain.

The transaction runner is a short database-only lifecycle boundary. It should
contain only:

- document row creation;
- document version row creation;
- document parse-run row creation or update;
- document chunk and source-span inserts for parse completion;
- required document audit writes;
- future outbox rows, if the document package later owns post-commit fan-out.

It must not contain:

- storage reads or writes;
- parser execution;
- AI generation;
- provider SDK calls;
- queue publishing;
- workflow starts;
- email, Stripe, or webhook calls.

Document/version creation is transactional because documents are the artifact
system of record. A document or immutable source version without its required
audit event is treated as incorrect product state. Upload-backed versions still
keep storage validation and byte-provider work outside the transaction; the
transaction only creates the document-version row and required audit event.

Parse completion and failure updates use guarded status transitions inside the
transaction. If a competing worker has already moved the run out of `running`,
the losing transition rolls back any chunks/source spans it attempted to insert
and does not emit a contradictory terminal audit event.

## API Visibility

`packages/api` exposes the smallest useful document path for agents and smoke
workflows:

- `POST /documents` creates a document shell.
- `POST /documents/{documentId}/versions/text` creates pasted-text version
  metadata.
- `POST /documents/{documentId}/versions/uploads/text/reserve` reserves storage
  metadata for an upload-backed text, Markdown, or CSV version.
- `POST /documents/{documentId}/versions/uploads/text` reserves storage,
  uploads server-side text bytes, and creates an upload-backed text-family
  version.
- `POST /documents/{documentId}/versions/uploads/text/finalize` creates an
  upload-backed version from an already available storage object.
- `POST /documents/versions/{documentVersionId}/parse/text` parses the version
  into chunks and source spans.
- `POST /documents/versions/{documentVersionId}/parse/uploaded-text` reads
  `text/plain`, Markdown, or CSV content through `packages/storage` and parses
  it into chunks and source spans.
- `POST /documents/versions/{documentVersionId}/parse/storage-backed-text`
  reads upload- or connector-backed `text/plain`, Markdown, or CSV content
  through `packages/storage` and parses it into chunks and source spans.
- `GET /documents/versions/{documentVersionId}/chunks` lists parsed chunks.

This path is intentionally text-family-only. It proves the lifecycle without
browser upload UX, OCR, or binary parsing. Because document versions do not
store raw content, the pasted-text parse route requires the source text again
and verifies it against the version checksum before writing chunks.
Storage-backed upload and connector text-family versions read content from the
owner-scoped storage service instead.

The route sequence is:

```text
POST /documents
  -> document.created

POST /documents/{documentId}/versions/text
  -> document.version.created

POST /documents/{documentId}/versions/uploads/text/reserve
  -> storage_object pending

POST /documents/{documentId}/versions/uploads/text
  -> storage_object pending
  -> storage_object available
  -> document.version.created

POST /documents/{documentId}/versions/uploads/text/finalize
  -> require available organization-owned storage_object
  -> document.version.created

POST /documents/versions/{documentVersionId}/parse/text
  -> document.parse.started
  -> document.parse.completed
  -> or document.parse.failed when parser execution rejects

POST /documents/versions/{documentVersionId}/parse/uploaded-text
  -> document.parse.started
  -> read storage text
  -> select plain text, Markdown, or CSV parser from version content type
  -> document.parse.completed
  -> or document.parse.failed when storage/parser execution rejects

GET /documents/versions/{documentVersionId}/chunks
  -> verify the version exists for the organization
  -> read-only chunk inspection
```

The corresponding action declarations live in `packages/documents/src/actions.ts`.
Root `pnpm actions:check` reverse-checks every `Documents` OpenAPI operation
against those declarations, so adding a public document route without a matching
`@repo/documents` action is drift.

The upload-native path is intentionally more specific than the older generic
version actions:

- `documents.version.upload.text.reserve`
- `documents.version.upload.text.create`
- `documents.version.upload.text.finalize`
- `documents.version.upload.text.parse`

`documents.version.upload.text.reserve` is still an action because it is a
public mutation that reserves document-owned upload metadata. It has an explicit
audit opt-out: the product-visible audit event is `document.version.created`,
which is emitted after bytes are available and a version is actually created.

`documents.version.upload.text.create` and
`documents.version.upload.text.parse` are covered by the
`documents.uploaded-text` journey in `packages/journeys`. The same journey also
proves `documents.create` and `documents.chunks.list`. Reserve and finalize do
not claim journey coverage until a journey exercises those exact API routes.

All routes are organization-scoped and require Better Auth API keys. The route
middleware keeps a coarse transport gate: write routes require
`organization: ["write"]`; chunk listing requires `organization: ["read"]`.
The documents API adapter must also pass the verified API key's permission
grants into `packages/documents` so the package service enforces the action
manifest permissions such as `document:create`, `document_version:create`,
`document_version:parse`, and `document_chunk:read` before durable lifecycle
work.

The API routes are not a full upload product. Do not add browser upload UX,
OCR, or AI parsing to the HTTP adapter until the package service has a durable
source-input boundary for that behavior. Connector imports should enter through
`@repo/connectors` materialization, then use the storage-backed parser route.

## Testing Expectations

Documents tests should cover three layers:

- parser unit tests for deterministic parsing and parse-result validation;
- service and repository tests for durable lifecycle state and audit behavior;
- API route/service tests for organization authorization, checksum validation,
  OpenAPI shape, and route-error mapping.

Use memory repositories from `@repo/documents/testing` for fast service tests.
Use Drizzle repository integration tests only when validating actual database
queries or migration-backed behavior.

The citation-source reader has focused query-shape proof that its projection
contains stable relationship keys only. Its DB-backed integration proof covers
the exact relationship, a chunk-only citation, missing and foreign targets,
and wrong document, version, chunk, and source-span parentage.

Transaction-aware parse lifecycle tests should prove:

- successful parse start commits the running parse-run row and
  `document.parse.started`;
- successful parse completion commits parse-run status, chunks, source spans,
  and `document.parse.completed`;
- successful parse failure commits failed status and `document.parse.failed`;
- required audit failure rolls back the matching row changes and chunk/source
  span writes;
- transaction runner modules do not import parser, storage, AI, or provider
  code.

## Current State

The current slice establishes schema, repository boundaries, memory repository
tests, Drizzle repository tests, and a lifecycle service for document,
version, parse-run, chunk, and source-span operations.

The parser boundary now includes plain text, Markdown, CSV, deterministic fake,
and AI extraction parser seams, chunking rules, source-span shape, and parse
result validation. The lifecycle service also consumes `packages/audit` as a
kernel primitive, emits document lifecycle audit events, and runs parse-run
start, completion, and failure writes through the package-local transaction
runner on the DB-backed path.

The API visibility slice exposes document creation, pasted text versions,
upload- and connector-backed text-family versions, pasted/storage-backed text
parsing, and chunk listing through organization-scoped API key routes.
`packages/journeys` now proves upload-backed plain text and Markdown paths plus
connector materialization through the running API and verifies chunks plus audit
events. The next larger slice should add browser upload UX or binary parser
support only after the storage and document contracts stay stable.
