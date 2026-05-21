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

## Workspaces

Workspaces are the first app-owned domain resource in this template. They are
scoped to Better Auth organizations and accessed through organization-scoped API
keys.

### GET /workspaces

List workspaces for the current API key organization.

- **Auth**: `x-api-key` with `organization: ["read"]`.
- **Query**: optional `organizationId`. When provided, it must match the API
  key's organization.
- **Response 200**:
  `{ "workspaces": [{ "id": "workspace_123", "organizationId": "org_123", "name": "Control Plane", "slug": "control-plane", "description": null, "createdAt": "2026-05-19T00:00:00.000Z", "updatedAt": "2026-05-19T00:00:00.000Z" }], "total": 1 }`
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization.

### POST /workspaces

Create a workspace inside an organization.

- **Auth**: `x-api-key` with `organization: ["write"]`.
- **Body**:
  `{ "organizationId": "org_123", "name": "Control Plane", "slug": "control-plane", "description": "Internal control plane work." }`
- **Response 201**: created workspace.
- **Response 400**: invalid request body.
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization.

### GET /workspaces/{workspaceId}

Return one workspace by id.

- **Auth**: `x-api-key` with `organization: ["read"]`.
- **Response 200**: workspace.
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without an organization scope.
- **Response 404**: workspace not found inside the API key organization.

### PATCH /workspaces/{workspaceId}

Update one workspace by id.

- **Auth**: `x-api-key` with `organization: ["write"]`.
- **Body**: any subset of `{ "name": "...", "slug": "...", "description": "..." }`.
- **Response 200**: updated workspace.
- **Response 400**: invalid request body.
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without an organization scope.
- **Response 404**: workspace not found inside the API key organization.

### DELETE /workspaces/{workspaceId}

Delete one workspace by id.

- **Auth**: `x-api-key` with `organization: ["write"]`.
- **Response 200**: `{ "deleted": true, "workspaceId": "workspace_123" }`
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without an organization scope.
- **Response 404**: workspace not found inside the API key organization.

## Documents

Documents are durable artifact records scoped to Better Auth organizations. The
current API path supports pasted text only so agents can exercise the lifecycle
without upload UX, connectors, OCR, or AI parsing.

Raw document content is not stored on the document version row. Until storage
backed parser inputs exist, text versions store metadata and a checksum, and
the parse endpoint requires the same text again. The API rejects parse requests
whose submitted text does not match the recorded version checksum.

### POST /documents

Create a document shell.

- **Auth**: `x-api-key` with `organization: ["write"]`.
- **Body**:
  `{ "organizationId": "org_123", "title": "Security Policy", "description": "Pasted policy text." }`
- **Response 201**: created document.
- **Response 400**: invalid request body.
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization.

### POST /documents/{documentId}/versions/text

Create a pasted-text version for a document.

- **Auth**: `x-api-key` with `organization: ["write"]`.
- **Body**:
  `{ "organizationId": "org_123", "contentText": "Plain text source.", "originalFilename": "policy.txt" }`
- **Response 201**: created document version metadata, including byte size and
  checksum.
- **Response 400**: invalid request body.
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization.
- **Response 404**: document not found inside the API key organization.

### POST /documents/versions/{documentVersionId}/parse/text

Parse a pasted-text version into chunks and source spans.

- **Auth**: `x-api-key` with `organization: ["write"]`.
- **Body**:
  `{ "organizationId": "org_123", "contentText": "Plain text source.", "maxChunkCharacters": 2000 }`
- **Response 200**: completed parse run, chunks, and source spans.
- **Response 400**: invalid body, invalid parse result, or text that does not
  match the version checksum. Checksum mismatches return
  `DOCUMENT_VERSION_CONTENT_MISMATCH`.
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization.
- **Response 404**: document version not found inside the API key organization.
- **Response 409**: parse run cannot transition from its current state.

### GET /documents/versions/{documentVersionId}/chunks

List chunks for a parsed document version.

- **Auth**: `x-api-key` with `organization: ["read"]`.
- **Query**: `organizationId`, optional `limit`.
- **Response 200**: `{ "chunks": [...], "total": 1 }`
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization.
- **Response 404**: document version not found inside the API key organization.

## AI

The shared AI route is an internal smoke path over `packages/ai`. It is not a
playground and should not contain product prompts or product-specific output
contracts.

### POST /ai/generations/text

Generate text through the AI service boundary.

- **Auth**: `x-api-key` with `organization: ["write"]`.
- **Body**:
  `{ "organizationId": "org_123", "prompt": "Summarize this evidence packet.", "workspaceId": "workspace_123", "modelProfile": "default" }`
- **Response 200**: generated text plus the serialized `ai_generations` ledger
  row.
- **Response 400**: invalid request body or AI input validation failure.
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization.
- **Response 404**: generation resource not found during a lifecycle transition.
- **Response 500**: AI configuration, repository, or audit failure.
- **Response 501**: requested AI operation mode is not implemented.
- **Response 502**: provider or output-validation failure.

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
