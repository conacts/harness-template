# API Standard

Read [`ingress-rate-limits.md`](./ingress-rate-limits.md) before changing
shared API ingress middleware, public routes, auth route mounting, webhooks,
cron triggers, or provider-facing request enforcement.

`packages/api` owns the shared Hono application and API domain modules.
`apps/api` is only the process shell that validates runtime env and starts the
server.

## Package Boundary

- `apps/api`: server startup, process-level env validation, and deployment
  entrypoints.
- `packages/api`: Hono app creation, routes, request and response schemas,
  use-case services, domain repositories for non-auth domains, and API tests.
- `packages/auth`: Better Auth configuration, auth policy constants, API key
  configs, browser-session resolution, and normalized product actors.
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

API request logging is installed once in `createApiApp` through
`packages/api/src/middleware/request-logging.ts`. Keep domain services
logger-free. Routes and services should return typed failures; the Hono app
boundary records request-level logs, request ids, path, status, service, and
environment context. Unexpected framework errors should enrich the request log
instead of writing ad hoc `console.error` calls.

API error responses use the shared `ErrorResponse` shape:

```json
{
  "code": "WORKSPACE_NOT_FOUND",
  "error": "Workspace not found."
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
workspace-like resources and their collaborators should live in the same domain
module when their use cases cross table boundaries.

`workspaces` is the template's first app-owned domain example. Durable workspace
behavior lives in `packages/workspaces`; `packages/api/src/modules/workspaces` is
the thin Hono/OpenAPI adapter that validates requests, attaches auth context,
maps domain errors to API wire errors, and exposes the HTTP contract.

Treat `workspaces` as the golden-standard package-backed domain shape for future
durable app-owned domains. New domains should copy this split unless the module
documents a specific reason to differ. If the standard needs to improve, update
`workspaces` first, then apply the improved pattern to other modules.

`dashboard` is the read-only composition exception. It owns no persistence and
accepts no caller-selected organization id. Its Effect service composes the
existing organization-scoped `WorkspacesService` list with the append-only
`AuditService` timeline, using the same normalized product actor for the tenant
boundary. `apps/app` combines that read model with the Better Auth application
session context to render organization identity, membership role, workspace
summary, audited activity, and honest zero-data setup state. Optional product
capabilities remain absent until they expose a real configured boundary.

Use `pnpm gen api-module --args name=<plural-module-name>` to scaffold this
shape for a new app-owned domain. Add `singular=<singular-resource-name>` when
the generator cannot derive the singular form cleanly. The generated repository
boundary exposes Effect methods and fails loudly through a typed repository
error until real Drizzle persistence is added; this keeps new modules obvious
without pretending a database table already exists.

The expected API adapter shape is:

- `route-errors.ts`: route-side translation from domain errors to API wire
  errors.
- `routes.ts`: Hono OpenAPI routes and response mapping.
- `schemas.ts`: Zod OpenAPI request and response contracts.
- `index.ts`: API adapter exports only. Export route factories, API service
  factories/types, route-error helpers, local API errors, and request/response
  schemas. Do not re-export repositories, domain services, provider clients, or
  owning-package errors through an API module barrel.

The root `packages/api/src/index.ts` may export API app creation, middleware
helpers, route factories, API service factories, queue infrastructure, and
request/response types that external app shells or tests need. It must not act
as a convenience barrel for owning packages such as `@repo/evidence`,
`@repo/documents`, or `@repo/workspaces`. Import domain behavior from the owning
package directly.

The expected owning package shape is:

- `errors.ts`: domain-specific errors used by service Effects.
- `service.ts`: use cases, authorization checks, audit emission, fan-out, and
  typed Effect returns for expected domain failures.
- `repository.ts`: Drizzle persistence functions for this domain.
- `audit/` when the package emits audit events. Keep action names and record
  helpers behind a package-local seam like `workspaces` or `documents`.
- `queues/` when the package emits or handles asynchronous internal work. Keep
  publishers and handlers as a package-local seam; do not publish queues
  directly from route handlers.
- dependency wiring for cross-cutting services such as audit and queues. Keep
  these as injectable package services, not singleton imports.
- `testing/*`: module-local actors, records, in-memory repositories, and other
  helpers once setup starts repeating across tests.
- `*.unit.test.ts`: fast tests beside the behavior they cover.
- `*.int.test.ts`: tests that require real harness resources.

Services should not throw HTTP-shaped errors for expected domain failures. Keep
domain errors in the module's `errors.ts`, return them through typed Effect
error channels from `service.ts`, and let `route-errors.ts` translate those
errors into API wire responses for `routes.ts`. Infrastructure and programmer
defects may still throw through the framework error handler.

New app-owned domain modules should be Effect-first internally. Route code
should call the `*Effect` service methods and run them through the module's
route-error adapter. Keep Promise or throwing wrappers only at explicit
framework, process, or compatibility boundaries.

## Package-Backed API Modules

Some routes expose a behavior package rather than owning an app-specific domain
directly. `packages/api/src/modules/documents` is the first example. It is an
HTTP adapter over `packages/documents`, not a separate document persistence
module.

Package-backed API modules should:

- keep persistence, parser, and provider behavior in the owning package;
- keep HTTP request/response schemas, auth middleware, and OpenAPI definitions
  in `packages/api`;
- map package errors into API-owned stable error codes;
- add route and service tests that prove the package can be exercised through
  the API boundary;
- avoid using `pnpm gen api-module` unless the module owns app-specific domain
  behavior like `workspaces`.

The documents API currently exposes only the text lifecycle: create a document,
create pasted-text version metadata, parse the version with the plain text
parser, and list chunks. It verifies parse text against the document version
checksum because raw source text is not stored on the version row.

The AI API currently exposes only `POST /ai/generations/text`. This is an
internal smoke path over `packages/ai`, not a broad playground. Keep prompts,
structured outputs, OCR workflows, and product-specific AI routes in the product
packages that own those use cases. The shared AI route should remain a narrow
way for agents to verify the package boundary through real API key auth,
OpenAPI validation, and stable API error mapping.

The evidence API exposes the durable claim and citation ledger from
`packages/evidence`. It is a package-backed adapter, not a product answer API.
Keep product-specific questionnaire, proposal, or review semantics in the
product package that creates the claim. The shared evidence route should stay
focused on creating claims, attaching citations, updating support status,
listing claims/citations, and reading claim bundles.

The connectors API exposes the provider-backed ingestion loop from
`packages/connectors`. It is a package-backed adapter over connector
connections, health checks, synchronous provider syncs, external resources,
artifact fetches, and connector-owned materialization into storage plus
connector-backed document versions. The mock provider remains the default
deterministic smoke path; Google Drive alpha uses the same API shape with
credential refs and opt-in live diagnostics. Provider adapters must not mutate
documents or evidence through these routes; evidence remains a product or
journey composition step after parsing.

## Audit Integration

Product-visible API use cases should emit audit events through `packages/audit`
when they create or change durable product state. The package that owns the
lifecycle should own the integration shape; its API module stays an adapter:

- let the owning package construct transaction-scoped audit dependencies;
- record audit after the authoritative state change succeeds;
- record audit before queue publishing or other downstream fan-out;
- map audit failures into the module's own typed error;
- map that typed error to a stable `ApiErrorCode`;
- test both the successful audit write and the failure path.

The workspaces package is the reference. Its `workspace.created` use case
transactionally persists the workspace, required audit event, and outbox
intent, then attempts queue dispatch after commit. The workspace routes can
inject a queue publisher or a complete service, but they do not replace the
package-owned transaction-scoped audit service. See `docs/harness/audit.md` for
the cross-package audit contract, transaction standard, and post-commit fan-out
rules.

System endpoints such as `/health` and `/ready` live in
`packages/api/src/modules/system`. Keep them separate from product domain
modules so `app.ts` remains a composition root. Public readiness responses
should expose stable dependency status only; raw provider or database exception
messages belong in local diagnostics, not the `/ready` JSON body.

Opt-in cron route examples live in `packages/api/src/modules/cron`. The root API
app mounts only jobs classified as `enabled-product` in `packages/cron`. The
organization digest is currently a `disabled-example`, so
`/api/cron/organization-digest` is absent from the default app and OpenAPI
document. When promoting a cron route, keep it infrastructure-facing: verify
the Vercel cron bearer token, start or enqueue durable work, and return JSON.
Do not run long agent or workflow logic directly in the route handler. Use
`packages/cron` for job ids, route paths, schedules, status, and Vercel cron
definition checks so API routes and deployment config do not drift.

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

Use `requireProductActor` for product routes that should accept either a valid
API key or a valid browser session. An explicit `x-api-key` header always uses
the API key path; it must not fall through to an ambient browser session when
the key is empty, invalid, or under-permissioned. Without that header, the
middleware passes only the unparsed cookie credential to the auth-owned
session resolver and receives a normalized user actor.

Browser authorization requires an active organization, a matching durable
membership, and role-derived product permission. When a route targets an
organization, assert that organization during auth middleware so a mismatch is
rejected before the product service runs. Audit identity should use the stable
user id or API key id from the normalized actor, never a session id or token.

Use `requireSessionActor` for browser-only routes such as the normalized
session-context diagnostic and the `/api-keys` credential-management routes.
Credential-management routes must remain browser-session-only so one API key
cannot mint another. Keep `requireApiKey` for integration routes that are
intentionally API-key-only. See [`auth.md`](./auth.md) and
[`api-keys.md`](./api-keys.md) for the actor, failure, role, and credential-
selection contracts.
