# Exports API Module Rules

This module is the HTTP adapter for `packages/exports`.

## Do

- Keep route handlers thin: validate transport input, attach API-key actor
  context, run the exports API service Effect, and return JSON.
- Keep organization authorization at the API boundary. The requested
  `organizationId` must match the API key actor organization.
- Use `POST /exports` for the v1 storage-backed render path. Rendering and
  storage orchestration belongs in `packages/exports`, not this adapter.
- Map exports package errors to stable API error codes in `route-errors.ts`.
- Regenerate and check OpenAPI after route or schema changes.

## Do Not

- Do not add export persistence, rendering, or storage provider logic here.
- Do not expose broad billing-style admin behavior for exports. Complete/fail
  routes are harness/testing rails until a product route requires more.
- Do not bypass Better Auth API-key middleware.
