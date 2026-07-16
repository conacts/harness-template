# API Endpoint Reference

The generated OpenAPI document is the source of truth for first-party API
routes, methods, request schemas, response schemas, security declarations, and
operation ids. This page intentionally does not maintain a second endpoint
inventory.

After starting the API, read the document from:

```text
GET /openapi.json
```

Use `HARNESS_API_URL` from `.harness/local/resolved.env` after
`pnpm runtime:setup`, or use the API direct URL for an explicit loopback
diagnostic.

The checked-in client artifact is generated from the same document:

```bash
pnpm openapi:generate
pnpm openapi:check
```

`pnpm openapi:check` fails when source routes and the checked-in client drift.
Public API action coverage is checked separately by `pnpm actions:check`.

Better Auth owns routes under `/api/auth/*`; those provider/plugin routes are
mounted by the auth boundary and are not duplicated in the first-party OpenAPI
document.

API-key-only routes use the `ApiKeyAuth` security scheme and Better Auth's
`x-api-key` header. Product routes may declare an `ApiKeyAuth` or
`BrowserSessionAuth` security choice and normalize both credential types into
the shared product actor. Never put API keys in paths, query strings, cookies,
or request bodies. Browser session cookie parsing remains inside Better Auth.

For architecture, adapter ownership, error mapping, and route testing rules,
see [`../harness/api.md`](../harness/api.md). For application CLI examples, see
[`../harness/cli.md`](../harness/cli.md).
