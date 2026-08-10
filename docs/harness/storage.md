# Storage Standard

`packages/storage` is the managed object layer for the template.

The package has two responsibilities:

1. expose typed, Files SDK-backed upload/delete helpers for byte storage, with
   Vercel Blob as the default provider;
2. own the typed metadata contract for storage objects.

Application domains should not write directly to Blob for ordinary product
files. They should reserve or look up a storage object, then attach that object
to their own domain record.

### Transaction-capable product eligibility

Storage owns mutable object-lifecycle eligibility even when another package
owns the product transition that links an object. The public
`createExportCompletionStorageObjectEligibilityPredicate` boundary requires the
same organization, `available` status, `export` purpose, byte size, and checksum.
It accepts a structural select executor so Exports can embed the Storage-owned
predicate in its guarded `pending -> completed` update on both the root database
and transaction executors.

This boundary is a database predicate, not a provider operation or a standalone
service precheck. Exports still owns its lifecycle mutation and required audit
write; Storage owns only the reusable object-eligibility semantics. Keeping the
predicate inside the guarded update avoids a check-then-write race and does not
hold a transaction open across Blob or Files SDK calls.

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

`upload_attempted_at` distinguishes a byte-free reservation from a reservation
whose deterministic provider key may contain bytes. Storage records it before
calling the provider. A non-null value is deliberately conservative: it means
the provider mutation may have happened, not that availability was proven.
`upload_settled_at` is recorded immediately after the provider upload resolves
or rejects. A null value on an upload-attempted row means an uploader may still
write bytes during the 15-minute settlement lease derived from
`upload_attempted_at`, so repair must keep the row discoverable and must not
tombstone it during that lease. Storage gives the provider operation a
14-minute abort deadline, leaving a one-minute settlement grace period. After
the durable lease expires, repair may conservatively delete the deterministic
key and tombstone metadata even when both inline settlement writes failed or
the uploader crashed before recording settlement.
The introducing settlement migration stamps every pre-settlement attempted row
at migration time because those rows predate this in-flight protocol and no
runtime had yet used the new settlement field.
The introducing migration stamps every pre-marker `pending` row at migration
time because those rows cannot prove that the old upload path never reached the
provider. That legacy value is an ambiguity marker, not a reconstructed upload
timestamp, and routes the row through provider deletion before tombstoning.

Lifecycle metadata updates must include the expected current status at the
repository layer. Service prechecks are not enough: concurrent `available`,
`failed`, and `deleted` transitions must not overwrite each other after both
callers have passed an earlier state check. Claiming the first provider upload
must also require `upload_attempted_at is null` in the repository update so
only one concurrent caller can reach provider I/O.

The database stores lifecycle metadata in `storage_object`. Future audit events
should record who transitioned an object and why; do not overload the object row
with full audit history.

`StorageService` owns the first upload-native object lifecycle:

- `reserveStorageObjectEffect` creates a `pending` row with a deterministic
  object key. Custom object keys are allowed only after passing the same
  provider object-key validation used by byte operations.
- `uploadReservedStorageObjectEffect` loads the reserved row by owner scope,
  persists `upload_attempted_at`, uploads bytes to the reserved key, and marks
  `upload_settled_at` when that provider operation finishes before marking the
  row `available` after a successful write. The upload body must have a known
  byte length and checksum before the provider call; the service verifies byte
  size and any supplied reserved checksum before recording the attempt. A
  second upload is rejected while possible bytes require repair.
- `markStorageObjectAvailableEffect` is available for non-Blob flows that have
  already made bytes durable and need to complete the metadata transition.
- `markStorageObjectFailedEffect` marks a `pending` object `failed` when upload
  or generation does not produce durable bytes.
- `deleteStorageObjectEffect` marks never-attempted `pending` rows `deleted`
  without a provider call. For an upload-attempted `pending` row it first
  claims repair by moving the row to `failed`, then deletes the deterministic
  provider key. The first repair keeps that claimed row discoverable until the
  uploader records `upload_settled_at`: a repeated repair before settlement
  returns without another provider call or tombstone. Successful uploader
  cleanup tombstones the row, while failed cleanup leaves settled `failed`
  state for a later delete-and-tombstone retry. An attempted-but-unsettled
  `failed` row remains nonterminal while its settlement lease is live; after
  lease expiry, delete-and-tombstone repair is terminal and repeatable. A
  `failed` row with no upload marker also follows the normal
  delete-then-tombstone path instead of waiting for settlement; provider
  deletion is conservative because legacy failed rows cannot prove that bytes
  are absent. `available`, settled `failed`, and `quarantined` rows follow the
  same normal path. This ordering keeps a concurrent upload from becoming
  available or leaving bytes behind an undiscoverable tombstone after repair
  claimed it.
- `repairStorageObjectEffect` exposes the same idempotent path with typed,
  secret-free disposition evidence for operators. It reports whether the
  reservation was abandoned without a provider call, a possible in-flight
  upload remains repairable after the first delete, possible bytes were deleted
  and tombstoned on a settled retry, or the object was already tombstoned.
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

## Provider And Database Reconciliation

Provider byte operations and storage metadata transitions are deliberately
non-atomic. `StorageService` must fail loudly when either side fails; a caller
must not interpret a typed failure as proof that provider bytes are absent or
that metadata reached the requested state.

The current reconciliation contract is:

| Operation | Provider outcome | Metadata outcome | Authoritative observation | Retry or repair owner |
| --- | --- | --- | --- | --- |
| Upload validation | not called | remains `pending` | no provider write was attempted | caller fixes input or explicitly marks the abandoned reservation `failed` |
| Upload | reported failure | `upload_settled_at` is recorded and `pending -> failed` succeeds | provider outcome can still be ambiguous after a transport failure, but no uploader can write later; metadata records that the upload did not complete normally | caller stops; a product flow that must prove byte absence owns provider verification or durable cleanup |
| Upload | reported failure | first settlement write fails, then fallback settlement plus `pending -> failed` succeeds | no uploader can write later, the row remains repairable, and the original provider failure is preserved | caller preserves the storage object id and runs delete-and-tombstone repair when byte absence must be proven |
| Upload | reported failure | both inline settlement writes fail, then `pending -> failed` succeeds | the original provider failure is preserved; the attempted/unsettled row remains discoverable and is treated as potentially in flight until its settlement lease expires | caller preserves the storage object id; repair waits during the lease, then deletes the deterministic key and tombstones metadata |
| Upload | reported failure | `pending -> failed` fails or loses a status race | the surfaced metadata error and a fresh owner-scoped row read are authoritative; the original provider error may be superseded and byte presence remains ambiguous | caller preserves the storage object id, rereads metadata, and escalates provider verification or durable cleanup to the owning product flow; blind upload retry is unsafe |
| Upload | succeeds | `pending -> available` succeeds | row and deterministic object key agree | none |
| Upload | succeeds | availability transition loses to a concurrent delete | service synchronously deletes the deterministic key and returns the lifecycle error | storage owns the foreground cleanup; a cleanup failure is returned and requires operator or durable product compensation |
| Upload attempt record | repository write fails | remains never-attempted `pending` | provider has not been called | caller may retry after the repository is healthy |
| Upload | succeeds | first settlement write fails, then fallback settlement plus `pending -> failed` succeeds | bytes may exist, but `upload_settled_at` proves no uploader can write later and `failed` keeps the row repairable | caller preserves the storage object id and runs delete-and-tombstone repair; the upload still returns the original repository failure |
| Upload | succeeds | both inline settlement writes fail, then `pending -> failed` succeeds | bytes may exist and settlement is not durable, so the failed row remains discoverable until the provider-operation deadline plus settlement grace expires | caller preserves the storage object id; repair waits during the lease, then deletes the deterministic key and tombstones metadata; the upload returns the first settlement repository failure |
| Upload | succeeds | repository availability transition fails after `upload_settled_at` is recorded | bytes may exist while the row remains `pending`, but no uploader can write later | caller preserves the storage object id and runs delete-and-tombstone repair; blind upload retry is rejected because overwrite is disabled |
| Delete a proven byte-free reservation | not called | `pending -> deleted` succeeds | tombstone is authoritative only when no provider upload was attempted | caller must not use this shortcut for a reservation with an ambiguous upload outcome |
| Repair races an in-flight upload | deterministic delete succeeds | `pending -> failed` succeeds while `upload_settled_at` remains null | the first delete may have preceded the provider upload; repeated repair does not call the provider or tombstone before settlement | wait for the upload result; successful uploader cleanup tombstones the row, while failed cleanup leaves a settled retryable row |
| Repair after an unsettled upload lease expires | deterministic delete succeeds | `pending` or `failed` -> `deleted` succeeds | the provider operation's abort deadline and settlement grace have elapsed, so no live uploader may write after deletion | repeat returns the existing tombstone; a wrong owner receives not-found without provider or metadata side effects |
| Repair an upload-attempted reservation | deterministic delete succeeds | a settled row completes `pending` or `failed -> deleted` | non-null `upload_settled_at` proves the provider upload cannot write after deletion; the provider key and tombstone agree | retry `repair_pending_upload_settlement` only after the upload result is known; repeating the completed repair returns the tombstone |
| Repair an upload-attempted reservation | deterministic delete fails | remains `failed` | possible bytes remain discoverable and ordinary pending deletion cannot skip the provider | retry the same repair after provider recovery |
| Delete an object that may have bytes | reported failure | unchanged | the prior row remains authoritative; byte presence is unknown | retry only when the provider delete contract is idempotent, otherwise verify provider state or use durable product compensation |
| Delete an object that may have bytes | succeeds | `available`, `failed`, or `quarantined` -> `deleted` succeeds | tombstone and provider agree | none |
| Delete an object that may have bytes | succeeds | tombstone transition fails | bytes are absent or deletion was accepted while metadata remains non-deleted | retry the idempotent delete-and-tombstone operation or use operator repair |

`markStorageObjectDeletedEffect` is a metadata-only escape hatch, not a
best-effort provider cleanup. It is accepted only when the caller owns and
documents byte deletion elsewhere. Exports is the current durable example: it
persists an `export_storage_cleanup_request` before dispatching byte deletion.
Connector materialization owns its foreground cleanup after document-version
failure. Those product workflows must not move their compensation state into
the storage primitive.

There is no silent best-effort upload or delete path in the high-level storage
effects. The surfaced failure remains typed. Provider-failure settlement keeps
the original provider error when the failed transition can still be recorded;
a repository failure may supersede it only when that transition also fails.
If a product correctness requirement cannot tolerate operator repair, its
owning package must persist a deterministic compensation record before treating
the workflow as recoverable. Classification alone is not permission to add a
generic storage queue, scheduler, or cleanup table.

## Operator Repair

Run repair only against the current worktree's derived local database and
provider environment. The command is owner-scoped, emits JSON without object
keys or provider secrets, and is safe to repeat:

```bash
pnpm storage:repair \
  --owner-type organization \
  --organization-id org_123 \
  --storage-object-id obj_123
```

Use `--owner-type user --owner-id user_123` for a user-owned object and
`--owner-type system` for a system object; either may include
`--organization-id` when the row is organization-scoped. The command delegates
to `repairStorageObjectEffect`. It does not scan, schedule, or choose product
compensation. `repair_pending_upload_settlement` remains retryable while the
15-minute settlement lease is live; a retry after expiry performs terminal
delete-and-tombstone repair. Documents, Connectors, and Exports must preserve
the storage object id from a surfaced upload failure so an operator can make
this bounded repair.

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

Use the declared package entrypoints to keep that boundary observable:

- `@repo/storage/core` owns provider-neutral object vocabulary, typed errors,
  repository/service contracts, and lifecycle construction. Importing it does
  not validate `BLOB_READ_WRITE_TOKEN` or load Files SDK or Vercel modules.
- `@repo/storage/providers/memory` is the explicit process-local byte adapter
  for injected tests and supported local flows.
- `@repo/storage/providers/vercel` owns Blob environment validation, Files SDK,
  the Vercel client, and the default hosted byte adapter. Missing or invalid
  provider configuration fails as `StorageProviderConfigurationError` when
  this adapter is selected without an explicit operation token. Upload, read,
  and delete inputs prefer their explicit token before consulting the
  environment fallback; adapter resolution is never reported as a repository
  failure.
- `@repo/storage` remains the bounded pre-1.0 compatibility surface. It
  re-exports provider-owned APIs and may therefore evaluate their runtime
  requirements; new provider-neutral consumers should use `/core`.

### DB-free testing fixture

`@repo/storage/testing` exports `createMemoryStorageObjectRepository` and the
narrow `createStorageTestHarness`. The harness composes that repository, the
existing process-local memory byte adapter, and the real `StorageService` with
deterministic ids and time. It is intended for package tests and disposable
consumer probes that need the complete reserve, upload, read, list, repair, and
delete lifecycle without Postgres or provider environment variables.

```ts
import { createStorageTestHarness } from "@repo/storage/testing"
import { Effect } from "effect"

const { storageService } = createStorageTestHarness()
const owner = {
  organizationId: "org_storage_test",
  type: "organization" as const,
}

const contentText = await Effect.runPromise(
  Effect.gen(function* () {
    const reserved = yield* storageService.reserveStorageObjectEffect({
      byteSize: 5,
      contentType: "text/plain",
      owner,
      purpose: "document",
    })

    yield* storageService.uploadReservedStorageObjectEffect({
      body: "hello",
      owner,
      storageObjectId: reserved.id,
    })

    const read = yield* storageService.readStorageObjectTextEffect({
      owner,
      storageObjectId: reserved.id,
    })

    return read.contentText
  })
)
```

The memory repository preserves exact owner scope, lifecycle compare-and-set
fields, settlement and repair metadata, production list ordering, typed
uniqueness failures, and defensive copies of returned records. The harness
models memory bytes as a testing substitution for records tagged
`vercel_blob`; it does not add a durable `local_fake` provider, choose a
self-hosted storage backend, or create any runtime fallback. Applications must
still select and configure a documented durable provider explicitly.

`createStorageService()` defers the default Vercel adapter import until a byte
operation needs it. The adapter resolves `BLOB_READ_WRITE_TOKEN` lazily only
when that operation does not supply its own token, so app-owned explicit
credentials remain usable even when the fallback environment value is absent
or malformed. Injecting `getBlobService` is the provider-neutral lifecycle
path: the resolver receives the storage object's recorded provider and returns
an explicitly selected `StorageLifecycleProviderService` with only the generic
upload, read, and delete effects. This lets accurately tagged `s3` or
`local_fake` records reach an injected adapter without auto-detection or an
implicit memory fallback. Without that injection, high-level byte operations
remain Vercel-only and reject another provider before loading the default
adapter. Vercel-specific `*BlobEffect` aliases and branded token types remain at
the provider and root compatibility boundaries. The generic provider and
lifecycle service types parameterize their expected failure type, so another
adapter can preserve its own typed errors without reporting them as Blob
failures; the default type argument retains the current Vercel compatibility
surface. A rejected asynchronous injected-provider resolver fails as the
non-retryable `StorageProviderResolutionError`, never as a repository error;
the original failure remains available as its cause.
Documents, Connectors, and Exports consume `/core` so their injected service and
testing entrypoints remain usable with unrelated Blob configuration. Their
service-option contracts preserve the injected provider error parameter until
each package deliberately maps Storage failures into its package-owned typed
error with the original failure retained as the cause.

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

The current object-key contract begins with an organization, user, or system
owner prefix; it does not include deployment or pull-request identity. Keep
`BLOB_READ_WRITE_TOKEN` unset in Vercel Preview so isolated Preview databases
cannot address colliding keys in a shared Blob store. Enabling Preview Blob
requires a deterministic pull-request namespace plus lifecycle cleanup for
that namespace.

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
Those high-level byte operations support `vercel_blob` through the default
adapter and support another recorded provider only through an explicitly
injected provider resolver. Rows reserved with future providers such as `s3` or
`local_fake` may still use metadata-only lifecycle helpers when another
documented adapter has handled the bytes. The lower-level adapter remains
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
