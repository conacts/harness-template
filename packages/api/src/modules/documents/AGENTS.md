# Documents API Module Rules

This module is the HTTP adapter for `packages/documents`.

## Do

- Read `docs/harness/documents.md` and `docs/harness/api.md` before changing
  these routes.
- Update `flows.md` when changing document lifecycle ordering, audit behavior,
  parser orchestration, or package coordination.
- Keep route handlers thin: validate transport input, attach API-key actor
  context, run the documents API service Effect, and return JSON.
- Keep organization authorization at the API boundary. The requested
  `organizationId` must match the API key actor organization.
- Treat pasted-text parsing as checksum-bound. The parse request text must match
  the document version checksum before chunks are written.
- Map documents package errors to stable API error codes in `route-errors.ts`.
- Regenerate and check OpenAPI after route or schema changes.

## Do Not

- Do not add document persistence queries here. Use `packages/documents`.
- Do not store raw source content in API module state.
- Do not add upload, connector, OCR, or AI parsing behavior here until the
  documents package service boundary supports it.
- Do not bypass Better Auth API-key middleware.
