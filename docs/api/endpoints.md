# API Endpoints

Base URL: use `HARNESS_API_URL` from `.harness/local/resolved.env` after
running `pnpm runtime:setup`.

## Authentication

Better Auth is mounted at `/api/auth/*`. Use Better Auth client/server methods
for user, session, organization, member, invitation, and API key workflows.

API keys use Better Auth's default `x-api-key` header. Do not pass API keys in
query strings, request bodies, cookies, or path parameters.

## OpenAPI

### GET /openapi.json

Return the generated OpenAPI document for first-party API routes.

- **Auth**: None.
- **Response 200**: OpenAPI 3.0 JSON document.

Better Auth plugin routes are mounted at `/api/auth/*` and are not duplicated in
this OpenAPI document. First-party protected routes use the `ApiKeyAuth`
security scheme, which maps to the `x-api-key` request header.

## System

### GET /health

Check whether the API process is running.

- **Auth**: None.
- **Response 200**: `{ "ok": true, "service": "api" }`

### GET /ready

Check whether the API can reach required dependencies.

- **Auth**: None.
- **Response 200**: `{ "ok": true, "database": { "ok": true } }`
- **Response 503**:
  `{ "ok": false, "database": { "ok": false, "error": "..." } }`

## Identity

### GET /identity

Describe the Better Auth-backed identity boundary.

- **Auth**: None.
- **Response 200**:
  `{ "module": "identity", "provider": "better-auth", "authBasePath": "/api/auth", "resources": ["user", "account", "session", "verification", "organization", "member", "invitation", "apikey"] }`

### GET /identity/api-key/context

Return the normalized actor context for the current API key.

- **Auth**: `x-api-key` with `organization: ["read"]`.
- **Response 200**:
  `{ "actorType": "api_key", "apiKeyId": "...", "configId": "org_test", "environment": "test", "organizationId": "...", "permissions": { "organization": ["read"] } }`
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without the required permissions.

## Error Format

First-party API errors return JSON.

```json
{
  "error": "Human-readable error message",
  "details": [
    {
      "message": "Validation message",
      "path": ["field"]
    }
  ]
}
```
