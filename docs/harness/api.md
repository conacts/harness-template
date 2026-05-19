# API Standard

`packages/api` owns the shared Hono application and API domain modules.
`apps/api` is only the process shell that validates runtime env and starts the
server.

## Package Boundary

- `apps/api`: server startup, process-level env validation, and deployment
  entrypoints.
- `packages/api`: Hono app creation, routes, request and response schemas,
  use-case services, domain repositories for non-auth domains, and API tests.
- `packages/auth`: Better Auth configuration, auth policy constants, API key
  configs, and normalized actor context helpers.
- `packages/db`: Drizzle schema, migrations, database client, and DB-specific
  test factories.

Do not put application CRUD directly in `apps/api` route files. Route files
should parse transport concerns and delegate to domain services.

Do not put application-specific CRUD in `packages/db` by default. Promote a
query into `packages/db` only when it is genuinely reusable database
infrastructure rather than API behavior.

Do not implement hand-rolled user, organization, member, session, or API key
CRUD in `packages/api`. Those models are Better Auth-owned and should flow
through `packages/auth`.

Use `@hono/zod-openapi` for API route definitions. This keeps validation,
runtime route behavior, and generated OpenAPI documentation tied to the same
schemas. The generated OpenAPI document is served from `/openapi.json`.
Every first-party route must define a stable `operationId`; `@repo/api-client`
uses those names to generate operation types consumed by clients such as
`apps/cli`.

All API errors must return JSON. Use the shared error handler in
`packages/api/src/middleware/error-handler.ts` rather than returning redirects
or framework-generated HTML errors.

API error responses use the shared `ErrorResponse` shape:

```json
{
  "code": "PROJECT_NOT_FOUND",
  "error": "Project not found."
}
```

`code` is the stable client-facing value and belongs to the `ApiErrorCode`
union in `packages/api/src/errors.ts`. `error` is a human-readable message.
Validation-style responses may also include `details`.

Keep error ownership local. API wire errors live in `packages/api`, and
domain-specific error factories should be co-located with the domain module in
`src/modules/*/errors.ts`. Package-specific errors in other packages should live
in that package's own `src/errors.ts` or module-level `errors.ts`. Do not create
a centralized error package unless duplication proves a small shared primitive is
needed.

## Domain Modules

Group modules around product concepts, not individual tables. For example,
project-like resources and their collaborators should live in the same domain
module when their use cases cross table boundaries.

`projects` is the template's first app-owned domain example. It intentionally
lives in `packages/api/src/modules/projects` because its authorization and use
cases are application behavior, while its Drizzle table and test data builders
live in `packages/db`.

The expected module shape is:

- `errors.ts`: domain-specific error factories that map to API wire codes.
- `routes.ts`: Hono OpenAPI routes and response mapping.
- `schemas.ts`: Zod OpenAPI request and response contracts.
- `service.ts`: use cases, authorization checks, and transactions.
- `repository.ts`: Drizzle persistence functions for this domain.
- `*.unit.test.ts`: fast tests beside the behavior they cover.
- `*.int.test.ts`: tests that require real harness resources.

System endpoints such as `/health` and `/ready` live in
`packages/api/src/modules/system`. Keep them separate from product domain
modules so `app.ts` remains a composition root.

## CLI Contract

`apps/cli` should call the running API by default. This keeps CLI behavior on
the same path as browser and HTTP clients, which prevents bypassing validation,
authorization, and API-level business rules.

Direct imports from `packages/api` are acceptable for in-process tests and
future harness tooling that intentionally exercises the Hono app without a
network hop. The CLI should not import domain repositories directly.

Endpoint documentation lives in `docs/api/endpoints.md`. Client and future CLI
expectations live in `docs/api/client.md`.

## Auth Boundary

Better Auth is mounted at `/api/auth/*`. `packages/api` should treat it as a
single auth boundary and should not parse `x-api-key` or session cookies
directly. Authenticated domain routes should receive normalized context from
`packages/auth`.
