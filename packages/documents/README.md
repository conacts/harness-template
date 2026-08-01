# @repo/documents

Durable document records for artifact workflow products.

Read `docs/harness/documents.md` for the durable architecture contract.

The documents package owns organization-scoped documents, immutable document
versions, parse runs, chunks, and citeable source spans. It makes artifacts
versioned, parseable, and reusable without deciding product-specific meaning.

## Scope

This package owns:

- document lifecycle contracts;
- document-specific typed errors;
- Drizzle queries for document persistence;
- audit event emission for document lifecycle transitions;
- memory repositories and test data helpers;
- parser contracts, validation, deterministic text-family parsers, and the
  generic AI extraction parser seam.

This package does not own raw Blob writes, product-specific prompt logic,
provider SDK imports, evidence decisions, or export formats.

## Entry Points

Use `@repo/documents/core` for provider-free lifecycle composition. It exposes
document/version/parse-run contracts, service and error types, repositories,
and deterministic plain-text, Markdown, CSV, and uploaded-text parser behavior.
It consumes `@repo/storage/core` and does not load Blob or AI environment.

Use `@repo/documents/parsers/ai-extraction` only when the generic AI extraction
adapter is selected. The adapter accepts an injected `AiService`; without one,
it loads the default `@repo/ai` runtime when parsing begins and fails loudly on
invalid AI configuration. The root `@repo/documents` entry point preserves its
pre-1.0 exports while sharing the provider-free core and lazy AI boundary.

`@repo/documents/citation-source` remains the narrow relationship-key reader
for Evidence. Do not replace it with the broader core or root entry point.

## Service Surface

Use `createDocumentsService` for lifecycle behavior:

- `createDocumentEffect`
- `createDocumentVersionEffect` for non-upload source versions
- `createUploadDocumentVersionEffect` for storage-backed uploaded source
  versions
- `getDocumentEffect`
- `getDocumentVersionEffect`
- `listDocumentsEffect`
- `startParseRunEffect`
- `completeParseRunEffect`
- `failParseRunEffect`
- `listDocumentChunksEffect`
- `parseUploadedTextDocumentVersionEffect` for storage-backed `text/plain`,
  Markdown, and CSV versions

Repository calls are package-local implementation details. Consumers should use
the service unless they are testing repository behavior directly.

`documentServiceAccessClassifications` exhaustively classifies that exported
service surface. Product lifecycle methods map to their document action ids and
require authorization in the service. Raw document/version/chunk/source-span
reads and citation validation are resource-reader ports: their API, Chat,
workflow, or example caller must authorize the enclosing product action and
preserve organization ownership before exposing results.

The public `src/service.ts` file is a compatibility re-export. Service
implementation lives under `src/service/`: factory/dependency wiring, lifecycle
operation groups, record lookups, parse-run state checks, and normalization.

`completeParseRunEffect` accepts parser chunks with source spans and persists
both durable chunk records and citeable source-span records.

Lifecycle methods emit audit events through `@repo/audit`. Inject `audit` in
tests or specialized runtimes only through an explicit persistence
composition. The default service uses the standard audit package wiring.

On the default DB-backed path, required lifecycle audit writes are
transactional with the owning document state transition.

## Persistence Composition

`createDocumentsService()` keeps the production default concise while making
custom rollback semantics visible:

| Mode | Use | Guarantee |
| --- | --- | --- |
| Default database transaction (`persistenceMode: "database"`) | Zero-option production composition; the property may be omitted. | Documents and required audit use repositories created from the same transaction executor. Repository, audit, and runner overrides are not accepted. |
| Explicit custom transaction (`persistenceMode: "custom-transaction"`) | A caller supplies `runLifecycleTransactionEffect` and the stable root `getRepository` resolver used by reads. | The runner must provide its transaction-scoped Documents repository and audit service. The root resolver must reflect the same logical store, and the caller owns and tests its atomicity. |
| Explicit direct/non-atomic composition (`persistenceMode: "direct"`) | Memory tests or deliberately non-atomic adapters may supply `getRepository` and `audit`. | No lifecycle transaction opens. Audit remains fail-loud, but a document write completed before a later failure may remain. |

Repository or audit overrides do not implicitly choose a mode. A composing
package must opt into custom-transaction or direct/non-atomic behavior rather
than allowing dependency injection to silently downgrade rollback guarantees.

Default Connector composition lets Documents own this boundary: it uses the
`"database"` mode and Documents' transaction-bound audit service. Connector
audit is not reused as a Documents persistence selector. Callers that need a
deliberately shared custom sink must construct and inject a Documents service
with `"custom-transaction"` or `"direct"` selected explicitly.

## Transaction Matrix

The matrix describes the default `persistenceMode: "database"` composition
unless a row is read-only. In `"custom-transaction"` mode, atomicity is only as
strong as the caller-supplied runner; in `"direct"` mode, lifecycle writes and
audit are fail-loud but non-atomic.

| Transition | Service Method | Mode | Atomic Writes | External Work |
|---|---|---|---|---|
| Create document | `createDocumentEffect` | transactional | `document`, `audit_event` | none |
| Create non-upload version | `createDocumentVersionEffect` | transactional | `document_version`, `audit_event` | none |
| Create upload-backed version | `createUploadDocumentVersionEffect` | external validation + transactional commit | `document_version`, `audit_event` | storage object lookup before transaction |
| Start parse run | `startParseRunEffect` | transactional | `document_parse_run`, `audit_event` | requires an available document version |
| Complete parse run | `completeParseRunEffect` | transactional guarded update | `document_parse_run`, `document_chunk`, `document_source_span`, `audit_event` | storage read, parser execution, and AI extraction before transaction |
| Fail parse run | `failParseRunEffect` | transactional guarded update | `document_parse_run`, `audit_event` | none |
| Parse uploaded text | `parseUploadedTextDocumentVersionEffect` | external work + transactional phases | delegates to parse-run transitions | storage read and parser execution outside transaction |
| Get/list documents | `getDocumentEffect`, `getDocumentVersionEffect`, `listDocumentsEffect`, `listDocumentChunksEffect` | read-only | none | none |

Document-specific audit event construction lives in `src/audit/`. The service
should call package-local audit recorders instead of building generic
`@repo/audit` inputs inline.

Document versions store source metadata, not raw content. Text callers should
store or resend raw text at the adapter boundary and use checksums to prove the
text being parsed still matches the durable version record.

Upload-backed document versions must be created with
`createUploadDocumentVersionEffect`. That method loads the storage object
through `@repo/storage`, requires it to be organization-owned by the document
organization, requires it to be `available`, and copies immutable source
metadata from the storage object into the document version. The generic
`createDocumentVersionEffect` intentionally rejects `sourceType: "upload"` so
callers cannot skip storage validation.

Upload-backed text parsing starts with `parseUploadedTextDocumentVersionEffect`.
It accepts upload versions whose content type resolves to `text/plain`,
Markdown, or CSV, reads text through the owner-scoped storage service, runs the
matching parser, and marks the parse run failed if storage or parser execution
fails after the run starts. PDF, OCR, and image upload parsing are intentionally
not implemented yet.

## API Adapter

HTTP routes live in `packages/api/src/modules/documents`, not in this package.
The API module is intentionally thin:

- require an organization-scoped API key;
- adapt request bodies into documents service calls;
- create pasted-text version metadata with byte size and SHA-256 checksum;
- reserve and upload storage-backed text, Markdown, or CSV source objects when
  requested;
- finalize available storage objects into upload-backed document versions;
- verify submitted parse text against the version checksum;
- run the plain text parser against pasted text or the selected deterministic
  parser against storage-backed uploaded text-family content;
- persist parse runs, chunks, source spans, and audit events through the
  documents service.

The current API-visible path is text-family-only:

```text
POST /documents
POST /documents/{documentId}/versions/text
POST /documents/{documentId}/versions/uploads/text/reserve
POST /documents/{documentId}/versions/uploads/text
POST /documents/{documentId}/versions/uploads/text/finalize
POST /documents/versions/{documentVersionId}/parse/text
POST /documents/versions/{documentVersionId}/parse/uploaded-text
GET  /documents/versions/{documentVersionId}/chunks
```

This path supports pasted text and storage-backed `text/plain`, Markdown, and
CSV uploads. Browser direct-upload UX, connector imports, OCR, PDF parsing, and
broader parser routes should be added later only when the package has the
corresponding input path.

## Parser Surface

Use `DocumentParser` for document parsing boundaries:

- `createPlainTextDocumentParser` parses deterministic paragraph chunks.
- `createMarkdownDocumentParser` normalizes Markdown blocks into deterministic
  chunks.
- `createCsvDocumentParser` normalizes CSV rows into header-labelled chunks.
- `createAiExtractionDocumentParser` from
  `@repo/documents/parsers/ai-extraction` calls `@repo/ai` through an injected
  or lazily resolved service and returns a normalized extracted-text chunk.
- `validateDocumentParseResultEffect` validates parser output before
  persistence.
- `createDeterministicFakeDocumentParser` from `@repo/documents/testing`
  supports tests without coupling them to plain text behavior.

Parser implementations return chunks and source spans. They do not write to the
database directly.

The AI extraction parser is fake-first and generic. It proves the kernel flow
`documents -> audit -> ai -> document chunks` without implementing real OCR,
PDF parsing, or product-specific extraction. It rejects oversized source text
before model execution; callers need a chunked extraction path for larger
documents.

If parsing fails after a parse run starts, the adapter or orchestrator should
call `failParseRunEffect` so the durable parse-run state and audit timeline do
not remain stuck in `running`.

## Repository Surface

The repository exposes durable persistence primitives used by the service:

- `createDocumentEffect`
- `getDocumentEffect`
- `listDocumentsEffect`
- `createDocumentVersionEffect`
- `getDocumentVersionEffect`
- `listDocumentVersionsEffect`
- `createDocumentParseRunEffect`
- `getDocumentParseRunEffect`
- `updateDocumentParseRunEffect`
- `createDocumentChunkEffect`
- `listDocumentChunksEffect`
- `createDocumentSourceSpanEffect`
- `listDocumentSourceSpansEffect`
