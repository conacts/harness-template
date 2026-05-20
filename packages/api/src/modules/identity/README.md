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

This module intentionally has no repository layer or integration test suite.
Persistence belongs to Better Auth through `packages/auth`; this API module owns
only the agent-facing HTTP boundary and its metadata contract.
