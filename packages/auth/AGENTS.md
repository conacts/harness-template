# Auth Package Rules

`packages/auth` owns Better Auth configuration, users, organizations,
memberships, sessions, API keys, and auth policy helpers.

## Do

- Read `docs/harness/api-keys.md` before changing API key behavior.
- Read `docs/harness/auth.md` before changing browser session or product actor
  behavior.
- Keep Better Auth as the source of truth for auth-owned tables and behavior.
- Keep API-key behavior under `src/api-key/`.
- Keep organization access control and organization-owned auth policy under
  `src/organization/`.
- Keep browser session resolution and typed session failures under
  `src/session/`.
- Keep `src/user/` as the reserved home for user-owned auth behavior. Do not
  add user services or exports there until the package owns behavior beyond
  Better Auth's base user table.
- Keep API key creation, listing, revocation, verification, and permission
  helpers here unless a documented authenticated product route exists.
- Hash secrets and redact credential output outside the explicit creation
  boundary.
- Cover policy and credential behavior with unit or integration tests.

## Do Not

- Do not parse API key headers in downstream packages.
- Do not duplicate user, organization, member, session, or API key tables
  outside the Better Auth-aligned schema.
- Do not add raw credential management endpoints without authenticated product
  authorization.
- Do not wrap static Better Auth configuration in Effect just for shape.
