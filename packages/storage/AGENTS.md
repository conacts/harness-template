# Storage Package Rules

`packages/storage` owns Vercel Blob environment validation and storage client
helpers.

## Do

- Read `docs/harness/provider-services.md` before adding storage operations.
- Keep Blob runtime values app-owned, usually in `apps/api`.
- Keep this package plain while it only owns env validation and client
  construction.
- Introduce a typed storage service only when the package owns uploads, deletes,
  signed URLs, listing, metadata reads, or copy/move behavior.

## Do Not

- Do not add a local storage service app unless a real emulator or dashboard is
  required.
- Do not retry Blob writes without deterministic object keys, overwrite
  semantics, or a content-addressed strategy.
- Do not log Blob tokens, signed URLs, raw file contents, or sensitive object
  metadata.
