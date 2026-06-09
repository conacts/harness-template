# Storage Standard

`packages/storage` is the managed object layer for the template.

The package has two responsibilities:

1. expose typed, Files SDK-backed upload/delete helpers for byte storage, with
   Vercel Blob as the default provider;
2. own the typed metadata contract for storage objects.

Application domains should not write directly to Blob for ordinary product
files. They should reserve or look up a storage object, then attach that object
to their own domain record.

## Boundary

Storage owns byte location, ownership, lifecycle, and provider metadata.
Document, export, eval, or workflow packages own what those bytes mean.

```txt
storage_object
  id = obj_123
  owner_type = organization
  owner_id = org_1
  organization_id = org_1
  object_key = orgs/org_1/documents/obj_123/policy.pdf
  content_type = application/pdf
  status = available

document_version
  id = docver_456
  document_id = doc_789
  storage_object_id = obj_123
  parser_status = parsed
```

The storage package must not parse PDFs, understand a product-specific artifact,
or decide document semantics. Product packages must not bypass storage metadata
for ordinary uploads, generated files, imports, reports, or workflow artifacts.

The documents API has two source paths:

- pasted text, which stores version metadata and a checksum only, then requires
  the parse request to resubmit matching text;
- upload-backed text-family content, which reserves a storage object, writes
  bytes through storage, creates an immutable document version that references
  the storage object, and parses by reading text back through storage.

Connector imports now use the same storage-backed model through
`@repo/connectors`: fetch the artifact, write bytes through storage, create a
connector-backed document version, and parse by reading text back through
storage. Generated files and large parser artifacts should follow the
storage-backed model when those flows exist.

## Ownership

Storage objects support three owners:

- `organization`: default for B2B product artifacts.
- `user`: personal imports, drafts, avatars, or onboarding files.
- `system`: generated artifacts that are not naturally user-owned.

Prefer organization ownership whenever an organization exists. User ownership is
for genuinely personal files or pre-organization flows.

`organization_id` is a query and authorization accelerator. For organization
owners it must match `owner_id`; for user or system owners it can scope the
object to an organization when useful.

## Lifecycle

The initial lifecycle is:

```txt
pending -> available -> deleted
        -> failed
        -> quarantined
```

`pending` means metadata has been reserved but bytes may not be durable yet.
`available` means bytes exist and metadata has been verified enough for product
use. `deleted` means the object should no longer be served. `quarantined` is for
future security or policy checks. `failed` is for failed upload or generation
attempts.

Lifecycle metadata updates must include the expected current status at the
repository layer. Service prechecks are not enough: concurrent `available`,
`failed`, and `deleted` transitions must not overwrite each other after both
callers have passed an earlier state check.

The database stores lifecycle metadata in `storage_object`. Future audit events
should record who transitioned an object and why; do not overload the object row
with full audit history.

`StorageService` owns the first upload-native object lifecycle:

- `reserveStorageObjectEffect` creates a `pending` row with a deterministic
  object key. Custom object keys are allowed only after passing the same
  provider object-key validation used by byte operations.
- `uploadReservedStorageObjectEffect` loads the reserved row by owner scope,
  uploads bytes to the reserved key, and marks the row `available` after the
  provider write succeeds. The upload body must have a known byte length and
  checksum before the provider call; the service verifies byte size and any
  supplied reserved checksum before marking metadata available.
- `markStorageObjectAvailableEffect` is available for non-Blob flows that have
  already made bytes durable and need to complete the metadata transition.
- `markStorageObjectFailedEffect` marks a `pending` object `failed` when upload
  or generation does not produce durable bytes.
- `deleteStorageObjectEffect` marks `pending` rows `deleted` before any provider
  delete, because bytes may not exist yet and concurrent uploads must not be
  orphaned. For `available`, `failed`, or `quarantined` rows, it deletes
  provider bytes by object key, then marks the row `deleted`.
- `markStorageObjectDeletedEffect` marks metadata deleted when the caller has a
  documented reason to handle byte deletion elsewhere.
- `readStorageObjectTextEffect` loads an `available` row by owner scope, reads
  UTF-8 text from the provider by reserved object key, and returns typed storage
  failures. This helper exists for uploaded `text/plain`, Markdown, and CSV
  document parser paths; it is not a generic PDF/OCR/download abstraction.

Storage lifecycle transitions are intentionally narrow. `pending` can become
`available`, `failed`, or `deleted`; `available`, `failed`, and `quarantined`
can become `deleted`. Do not add broad state rewrites unless a product flow
needs a documented retry or quarantine policy.

## Blob Writes

Vercel Blob is the default provider. Server-side Blob operations go through the
storage package's Files SDK adapter; use `createStorageBlobService` for uploads
and deletes instead of importing `@vercel/blob` directly in product code. Keep
the package's `@vercel/blob/client` browser-upload export only for the explicit
client-upload route-handler flow.

Provider-specific code lives under `packages/storage/src/providers`. Shared
provider contracts and object-key validation live at the provider root; the
Vercel Blob adapter lives under `packages/storage/src/providers/vercel`. Keep
product-facing storage behavior at the package root; the provider directory is
the adapter boundary to external SDKs.

Files SDK is the portability layer for provider byte operations. New byte
providers should first implement the storage provider contract through a
package-local Files SDK adapter or client factory, then wire provider dispatch
through `StorageService` only after the lifecycle, ownership, and typed-error
rules below are covered by tests. Do not let product packages pick SDK adapters
directly; product code should depend on storage object metadata and high-level
storage effects.

Local API dev and e2e runs may use the storage package's in-memory Blob adapter
when the process is not running on Vercel and `BLOB_READ_WRITE_TOKEN` is absent.
That adapter is process-local and exists only to make repo-local commands such
as `pnpm test:e2e` prove storage-backed document, connector, and export flows
without hosted credentials. Vercel deployments and local runs with a real Blob
token continue to use the Vercel Blob adapter.

Blob writes must be boring and deterministic:

- object keys must come from reserved storage object metadata or an equivalent
  deterministic/content-addressed key;
- Vercel Blob Files SDK clients are constructed with `addRandomSuffix: false`
  and `allowOverwrite: false`;
- provider failures are typed as `StorageBlobProviderError` and must not include
  Blob tokens, signed URLs, or raw file contents;
- retries should only be added around idempotent flows where duplicate attempts
  cannot silently overwrite existing bytes;
- deletes operate by object key and should be paired with a metadata lifecycle
  transition.

Product packages should prefer `uploadReservedStorageObjectEffect` and
`deleteStorageObjectEffect` over calling the lower-level Blob adapter directly.
Those high-level byte operations currently support `vercel_blob` objects only.
Rows reserved with future providers such as `s3` or `local_fake` may still use
metadata-only lifecycle helpers when another documented adapter has handled the
bytes, but storage-owned upload/read/delete helpers must reject unsupported
providers until real provider dispatch exists. The lower-level adapter remains
useful for provider-specific tests or future flows that need a different
metadata transaction boundary.

Signed URL, listing, and broader binary download helpers should be added only
when a product flow needs them. Keep those helpers behind storage-owned typed
errors.

## Database

`packages/db` owns the `storage_object` table and migration. The table includes
database-level checks for storage enums, non-empty object keys/content types,
non-negative byte sizes, and organization-owner consistency. `packages/storage`
owns the repository and service that operate on that table.

Application code should call `packages/storage` instead of writing
`storage_object` rows directly unless a module has a documented reason to own a
specialized storage transaction.

Storage object reads and lifecycle transitions must be scoped by the normalized
owner, not only by object id. Service calls such as get, mark-available, and
mark-deleted require the same owner scope used for listing so future API routes
or product packages cannot accidentally cross tenant boundaries.

Organization-owned rows must have a non-null `organization_id` equal to
`owner_id`. PostgreSQL check constraints treat null results as passing, so the
database check must explicitly require `organization_id is not null` for
`owner_type = 'organization'`.

## Product Actions

Storage is a provider primitive, not the product capability manifest. The
upload-native product actions currently live in `packages/documents` because
users and agents are creating, finalizing, and parsing document versions. Storage
should get its own action manifest only when storage objects become directly
user-facing product capabilities. Do not add storage actions just to satisfy
document upload coverage; document routes should be covered by
`@repo/documents` actions.

The current storage-backed proof paths are
`packages/journeys/src/journeys/documents.e2e.test.ts` for upload-backed text
and `packages/journeys/src/journeys/connectors.e2e.test.ts` for
connector-backed text: create an organization and workspace, create a document,
write text-family artifacts through storage, create storage-backed versions,
parse them, verify chunks, and verify audit events.
