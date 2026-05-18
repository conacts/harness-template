# API Client Contract

The API is the default integration boundary for local tools, future browser
clients, and `apps/cli`.

## Defaults

- Read the API origin from `HARNESS_API_URL`.
- Prefer the value in `.harness/local/resolved.env` after
  `pnpm runtime:setup`.
- Treat non-2xx responses as command failures.
- Preserve the API error body in CLI output so validation and domain failures
  remain visible.

## CLI Behavior

`apps/cli` should call the running API instead of importing database
repositories. This keeps validation, authorization, and domain behavior on the
same path used by HTTP clients.

Direct in-process use of `@repo/api` is acceptable for tests and harness tools
that intentionally exercise the Hono app without a network hop. Those callers
should use `createApiApp` with injected dependencies.

## OpenAPI

Generated API documentation is available at `/openapi.json`. Future typed
clients should be generated from that document or share the Zod schemas exposed
by `@repo/api`; do not hand-maintain a separate request contract.
