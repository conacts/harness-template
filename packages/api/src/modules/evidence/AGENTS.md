# Evidence API Module Rules

This module is the HTTP adapter for `packages/evidence`.

## Do

- Read `docs/harness/evidence.md` and `docs/harness/api.md` before changing
  these routes.
- Keep route handlers thin: validate transport input, attach API-key actor
  context, run the evidence API service Effect, and return JSON.
- Keep organization authorization at the API boundary. The requested
  `organizationId` must match the API key actor organization.
- Map evidence package errors to stable API error codes in `route-errors.ts`.
- Export only API adapter-owned behavior from `index.ts`: route factories, API
  service factories/types, route-error helpers, local API errors, and schemas.
- Regenerate and check OpenAPI after route or schema changes.

## Do Not

- Do not add evidence persistence queries here. Use `packages/evidence`.
- Do not re-export `@repo/evidence` repositories, services, records, or errors
  through this module barrel.
- Do not add product-specific questionnaire, proposal, review, or answer
  semantics here. Product packages should create and consume evidence claims.
- Do not bypass Better Auth API-key middleware.
