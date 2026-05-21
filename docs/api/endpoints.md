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

## Projects

Projects are the first app-owned domain resource in this template. They are
scoped to Better Auth organizations and accessed through organization-scoped API
keys.

### GET /projects

List projects for the current API key organization.

- **Auth**: `x-api-key` with `organization: ["read"]`.
- **Query**: optional `organizationId`. When provided, it must match the API
  key's organization.
- **Response 200**:
  `{ "projects": [{ "id": "project_123", "organizationId": "org_123", "name": "Control Plane", "slug": "control-plane", "description": null, "createdAt": "2026-05-19T00:00:00.000Z", "updatedAt": "2026-05-19T00:00:00.000Z" }], "total": 1 }`
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization.

### POST /projects

Create a project inside an organization.

- **Auth**: `x-api-key` with `organization: ["write"]`.
- **Body**:
  `{ "organizationId": "org_123", "name": "Control Plane", "slug": "control-plane", "description": "Internal control plane work." }`
- **Response 201**: created project.
- **Response 400**: invalid request body.
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization.

### GET /projects/{projectId}

Return one project by id.

- **Auth**: `x-api-key` with `organization: ["read"]`.
- **Response 200**: project.
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without an organization scope.
- **Response 404**: project not found inside the API key organization.

### PATCH /projects/{projectId}

Update one project by id.

- **Auth**: `x-api-key` with `organization: ["write"]`.
- **Body**: any subset of `{ "name": "...", "slug": "...", "description": "..." }`.
- **Response 200**: updated project.
- **Response 400**: invalid request body.
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without an organization scope.
- **Response 404**: project not found inside the API key organization.

### DELETE /projects/{projectId}

Delete one project by id.

- **Auth**: `x-api-key` with `organization: ["write"]`.
- **Response 200**: `{ "deleted": true, "projectId": "project_123" }`
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without an organization scope.
- **Response 404**: project not found inside the API key organization.

## Cron

Cron routes are internal API routes invoked by Vercel Cron.

### GET /api/cron/organization-digest

Start the scheduled organization digest workflow.

- **Auth**: `Authorization: Bearer <CRON_SECRET>`.
- **Response 202**: accepted cron trigger payload.
- **Response 401**: missing or invalid cron bearer token.
- **Response 500**: cron authentication or workflow starter is not configured.

## Error Format

First-party API errors return JSON.

```json
{
  "code": "VALIDATION_FAILED",
  "error": "Human-readable error message",
  "details": [
    {
      "message": "Validation message",
      "path": ["field"]
    }
  ]
}
```
