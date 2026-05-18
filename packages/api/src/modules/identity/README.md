# Identity Module

Identity owns users, organizations, and memberships.

Keep HTTP routes, request schemas, use-case orchestration, and Drizzle
repositories in this module until another package genuinely needs the same
behavior. `packages/db` owns schema, migrations, the database client, and
database test factories; it should not grow application-specific CRUD by
default.

Expected file shape as the module grows:

- `routes.ts`: Hono OpenAPI routes and response mapping.
- `schemas.ts`: Zod OpenAPI request and response contracts.
- `service.ts`: use cases, authorization checks, and transactions.
- `repository.ts`: Drizzle persistence functions for this domain.
- `*.test.ts`: tests beside the behavior they cover.

The module currently exposes CRUD endpoints for:

- `GET|POST /identity/users`
- `GET|PATCH|DELETE /identity/users/:id`
- `GET|POST /identity/organizations`
- `GET|PATCH|DELETE /identity/organizations/:id`
- `GET|POST /identity/memberships`
- `GET|PATCH|DELETE /identity/memberships/:id`
