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
- Use Better Auth client/server methods for `/api/auth/*` workflows.
- Send API keys with `x-api-key` only.
- Use `GET /identity/api-key/context` as the first smoke test when wiring a new
  API key into a local tool or agent.

## CLI Behavior

`apps/cli` should call the running API instead of importing database
repositories. This keeps validation, authorization, and domain behavior on the
same path used by HTTP clients.

The initial CLI commands are:

- `pnpm cli health`: call `GET /health`.
- `pnpm cli ready`: call `GET /ready`.
- `pnpm cli identity`: call `GET /identity`.
- `pnpm cli doctor`: combine harness doctor output with API health and
  readiness probes.
- `pnpm cli api-keys context --key <key>`: call
  `GET /identity/api-key/context` with `x-api-key`.
- `pnpm cli api-keys create|list|revoke`: manage Better Auth keys locally
  through `packages/auth/server` so key bootstrap does not require an
  unauthenticated HTTP management route.
- `pnpm cli projects list|create|get|update|delete`: call the first app-owned
  projects API routes with `x-api-key`.

CLI output should be JSON by default so agents can parse smoke-test results
without scraping prose. Use `pnpm --silent cli ...` when stdout is consumed by
another tool, otherwise pnpm may print script lifecycle banners before the JSON
envelope.

Direct in-process use of `@repo/api` is acceptable for tests and harness tools
that intentionally exercise the Hono app without a network hop. Those callers
should use `createApiApp` with injected dependencies.

## OpenAPI

Generated API documentation is available at `/openapi.json`. Future typed
clients for first-party routes should be generated from that document or share
the Zod schemas exposed by `@repo/api`; do not hand-maintain a separate request
contract. Protected first-party routes use the `ApiKeyAuth` OpenAPI security
scheme. Better Auth routes are mounted separately at `/api/auth/*`.
