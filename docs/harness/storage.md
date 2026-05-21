# Storage Standard

`packages/storage` is the managed object layer for the template.

The package has two responsibilities:

1. expose the Vercel Blob client/env helpers needed to store bytes;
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

The database stores lifecycle metadata in `storage_object`. Future audit events
should record who transitioned an object and why; do not overload the object row
with full audit history.

## Provider Rules

Vercel Blob is the default provider. The current package intentionally starts
with metadata lifecycle operations; raw Blob upload, delete, list, and signed
URL helpers should be added only when a product flow needs them.

Before adding provider mutations:

- use deterministic object keys or content-addressed keys;
- define overwrite semantics explicitly;
- add typed provider failures that do not include Blob tokens or signed URLs;
- add retries only for idempotent operations;
- test credential failures, provider failures, and success paths.

## Database

`packages/db` owns the `storage_object` table and migration. `packages/storage`
owns the repository and service that operate on that table.

Application code should call `packages/storage` instead of writing
`storage_object` rows directly unless a module has a documented reason to own a
specialized storage transaction.
