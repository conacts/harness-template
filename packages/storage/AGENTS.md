# Storage Package Rules

`packages/storage` owns Vercel Blob environment validation, Files SDK-backed
storage client helpers, and the managed storage-object metadata service.

## Do

- Read `docs/harness/storage.md` before changing object ownership, lifecycle,
  provider metadata, or object-key behavior.
- Read `docs/harness/provider-services.md` before adding provider mutations or
  local storage services.
- Keep Blob runtime values app-owned, usually in `apps/api`.
- Keep raw Blob byte operations behind typed package helpers and Files SDK
  provider adapters.
- Keep provider-specific SDK adapters under `src/providers/<provider>`.
- Use deterministic object keys and package-owned typed errors for Blob writes.
- Use `StorageService` for metadata lifecycle operations instead of direct
  downstream writes to `storage_object`.

## Do Not

- Do not add a local storage service app unless a real emulator or dashboard is
  required.
- Do not parse documents, infer product semantics, or attach storage objects to
  product resources in this package.
- Do not import `@vercel/blob` directly in product packages for ordinary
  uploads or deletes.
- Do not retry Blob writes without deterministic object keys, explicit overwrite
  semantics, or a content-addressed strategy.
- Do not log Blob tokens, signed URLs, raw file contents, or sensitive object
  metadata.
