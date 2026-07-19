# Identity Module

Identity is backed by Better Auth.

`packages/auth` owns user, account, session, organization, member, invitation,
and API key behavior. `packages/api` mounts the Better Auth handler at
`/api/auth/*` and exposes this module only as API metadata for agents.

Do not reintroduce hand-rolled identity CRUD in `packages/api`. If a route needs
to manage users, organizations, members, or API keys, call Better Auth through
`packages/auth` so auth state has one source of truth.

The module currently exposes:

- `GET /identity`: Better Auth identity metadata.
- `GET /identity/api-key/context`: normalized context for any valid API key.
- `GET /identity/session/context`: normalized user, active organization,
  membership, and role-derived permission context for a validated browser
  session. An optional `organizationId` query asserts the active tenant.
- `GET /identity/session/application-context`: the signed-in account,
  Better Auth-authorized organization choices, and the validated active
  membership actor. An authenticated account with no active organization may
  receive an empty organization list or choose from its memberships without
  exposing protected application content first.

This module intentionally has no repository layer. Session and membership
resolution belongs to Better Auth through `packages/auth`; this API module owns
only the HTTP adapter and its metadata contract.
