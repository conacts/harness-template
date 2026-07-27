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
- `pnpm cli workspaces list|create|get|update|delete`: call the first app-owned
  workspaces API routes with `x-api-key`.
- `pnpm cli documents ...`: call the package-backed documents API routes with
  `x-api-key`.
- `pnpm cli evidence ...`: call the stable evidence API operations through typed
  operation helpers with `x-api-key`.

The document CLI covers the core pasted-text lifecycle:

- `create`
- `create-text-version`
- `parse-text-version`
- `list-chunks`

It also covers upload-backed text lifecycle commands:

- `reserve-text-upload`
- `create-uploaded-text-version`
- `finalize-uploaded-text-version`
- `parse-uploaded-text-version`

The commands do not import document repositories or package internals.
Pasted-text parse commands require source text again because versions store
metadata and a checksum, not raw source content.

The AI API currently exposes only `POST /ai/generations/text` for internal
smoke checks. There are no dedicated CLI commands yet because product-specific
AI flows should be designed in the product package that owns the prompt and
output contract.

The evidence CLI and direct HTTP/OpenAPI surface exercise the no-UI support
lifecycle:

- create evidence claim;
- attach citation to a parsed document chunk/source span;
- reject duplicate citation attempts;
- update support status;
- reject no-op support updates;
- read the claim bundle.

CLI output should be JSON by default so agents can parse smoke-test results
without scraping prose. Use `pnpm --silent cli ...` when stdout is consumed by
another tool, otherwise pnpm may print script lifecycle banners before the JSON
envelope.

Direct in-process use of `@repo/api` is acceptable for tests and harness tools
that intentionally exercise the Hono app without a network hop. Those callers
should use `createApiApp` with injected dependencies.

## OpenAPI

Generated API documentation is available at `/openapi.json`.

`packages/api-client` owns the generated first-party API contract:

- `packages/api-client/src/openapi.json`: generated OpenAPI document.
- `packages/api-client/src/openapi.generated.ts`: generated TypeScript
  contract from `openapi-typescript`.
- `packages/api-client/src/index.ts`: small type helpers for operation
  responses, request bodies, query params, and path params.
- `packages/api-client/src/client.ts`: explicit first-party operation helpers
  for stable client slices such as workspaces and documents.

The API server is a development-only dependency of the client package. OpenAPI
generation may construct `createApiApp` inside the repository, but the public
source and `production` exports must remain free of the server runtime graph.
Run `pnpm --filter @repo/api-client test:consumer` to build and materialize a
production-only disposable consumer, verify `@repo/api` is absent, and exercise
the root, client, and runtime exports.

Use `createApiOperationsClient` from `@repo/api-client/client` when a CLI,
agent, or small local tool repeatedly calls a stable first-party operation. The
helper should own the HTTP method, path construction, auth header wiring, and
request/response typing while returning a predictable `{ ok, data | error }`
result that preserves API error bodies. The current stable helper slices are
workspaces, documents, and evidence.

Use direct OpenAPI operation types from `@repo/api-client` when adding a new API
route, writing route tests, or prototyping a single call that does not yet
justify a named helper. Promote repeated path, method, or body assembly into
`@repo/api-client/client` before copying it across CLI commands, agents, or
scripts.

Regenerate the contract after API route/schema changes:

```bash
pnpm openapi:generate
```

Check committed generated files are current:

```bash
pnpm openapi:check
```

`pnpm verify` includes `pnpm openapi:check` so drift fails before broader
verification.

Runtime clients should stay small and explicit. `apps/cli` uses the generated
operation types from `@repo/api-client`, but it keeps its own straightforward
fetch wrapper in `apps/cli/src/api-client.ts`. Do not introduce a large
generated runtime SDK unless the API surface becomes too broad to maintain
with a typed fetch helper.

Protected first-party routes use the `ApiKeyAuth` OpenAPI security scheme.
Better Auth routes are mounted separately at `/api/auth/*`.
