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
current API path supports pasted text plus upload-backed `text/plain` versions
so agents can exercise the lifecycle without upload UX, connectors, OCR, or AI
parsing.

Raw document content is not stored on the document version row. Pasted-text
versions store metadata and a checksum, and the pasted-text parse endpoint
requires the same text again. Upload-backed text versions read source content
from `packages/storage` after the storage object is available.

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

### POST /documents/{documentId}/versions/uploads/text/reserve

Reserve organization-scoped storage metadata for a future text upload.

- **Auth**: `x-api-key` with `organization: ["write"]`.
- **Body**:
  `{ "organizationId": "org_123", "byteSize": 1024, "checksumSha256": "sha256...", "originalFilename": "policy.txt" }`
- **Response 201**: `{ "storageObject": { ... } }` with `status: "pending"`.
- **Response 400**: invalid request body.
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization.
- **Response 404**: document not found inside the API key organization.

### POST /documents/{documentId}/versions/uploads/text

Create an upload-backed text version in one server-side step.

- **Auth**: `x-api-key` with `organization: ["write"]`.
- **Body**:
  `{ "organizationId": "org_123", "contentText": "Plain text source.", "originalFilename": "policy.txt" }`
- **Response 201**: `{ "storageObject": { ... }, "version": { ... } }` with an
  available storage object and an upload-backed document version.
- **Response 400**: invalid request body or storage/document validation failure.
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization.
- **Response 404**: document not found inside the API key organization.

### POST /documents/{documentId}/versions/uploads/text/finalize

Create an upload-backed text version from an already available storage object.

- **Auth**: `x-api-key` with `organization: ["write"]`.
- **Body**:
  `{ "organizationId": "org_123", "storageObjectId": "obj_123" }`
- **Response 201**: `{ "storageObject": { ... }, "version": { ... } }`.
- **Response 400**: invalid request body or storage/document validation failure.
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization.
- **Response 404**: document or storage object not found inside the API key
  organization.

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

### POST /documents/versions/{documentVersionId}/parse/uploaded-text

Parse an upload-backed `text/plain` document version into chunks and source
spans.

- **Auth**: `x-api-key` with `organization: ["write"]`.
- **Body**:
  `{ "organizationId": "org_123", "maxChunkCharacters": 2000 }`
- **Response 200**: completed parse run, chunks, and source spans.
- **Response 400**: invalid body, non-upload version, non-text storage object,
  invalid parse result, or unreadable storage content.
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

## Connectors

Connectors expose provider-backed ingestion primitives scoped to Better Auth
organizations. The current implementation is the deterministic mock provider,
so agents can exercise connection, health, sync, resource, and artifact fetch
flows without browser automation or live provider credentials.

The connector endpoint auth lines below list the action-specific API key
permissions enforced by the route middleware. The requested `organizationId`
must still match the API key organization.

### POST /connectors/connections

Create a connector connection with a stable credential reference.

- **Auth**: `x-api-key` with `connector_connection: ["create"]`.
- **Body**:
  `{ "organizationId": "org_123", "providerId": "mock", "displayName": "Security Drive", "credentialRef": { "type": "test_fixture", "id": "mock_fixture" } }`
- **Response 201**: created connector connection.
- **Response 400**: invalid request body.
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization
  or required action permissions.
- **Response 409**: duplicate credential reference for the provider.

### GET /connectors/connections

List connector connections for an organization.

- **Auth**: `x-api-key` with `connector_connection: ["read"]`.
- **Query**: `organizationId`, optional `providerId`, `status`, `limit`.
- **Response 200**: `{ "connections": [...], "total": 1 }`
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization
  or required action permissions.

### GET /connectors/connections/{connectionId}

Return one connector connection by id.

- **Auth**: `x-api-key` with `connector_connection: ["read"]`.
- **Query**: `organizationId`.
- **Response 200**: connector connection.
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization
  or required action permissions.
- **Response 404**: connector connection not found inside the organization.

### POST /connectors/connections/{connectionId}/health-check

Run the configured provider health check and persist the audited health result.

- **Auth**: `x-api-key` with `connector_connection: ["update"]`.
- **Body**: `{ "organizationId": "org_123" }`
- **Response 200**: updated connector connection.
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization
  or required action permissions.
- **Response 404**: connector connection not found inside the organization.
- **Response 409**: connection state does not allow health recording.
- **Response 502**: provider health operation failed.

### POST /connectors/connections/{connectionId}/sync

Run a provider-backed sync synchronously for the current stage, persist
resources and cursor state, and return the completed sync job.

- **Auth**: `x-api-key` with `connector_sync_job: ["create"]` and
  `connector_external_resource: ["create"]`.
- **Body**:
  `{ "organizationId": "org_123", "mode": "incremental", "cursorKey": "mock_fixture_cursor" }`
- **Response 201**: completed connector sync job.
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization
  or required action permissions.
- **Response 404**: connector connection not found inside the organization.
- **Response 409**: connection state does not allow sync.
- **Response 502**: provider sync operation failed.

### GET /connectors/resources

List external resources discovered by connector syncs.

- **Auth**: `x-api-key` with `connector_external_resource: ["read"]`.
- **Query**: `organizationId`, optional `connectionId`, `providerId`,
  `status`, `limit`.
- **Response 200**: `{ "resources": [...], "total": 1 }`
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization
  or required action permissions.

### POST /connectors/resources/{externalResourceId}/artifact

Fetch a provider artifact for one external resource and persist fetched
artifact metadata. The mock provider returns fixture text directly in the
response; storage materialization is deferred.

- **Auth**: `x-api-key` with `connector_external_artifact: ["create"]`.
- **Body**:
  `{ "organizationId": "org_123", "kind": "source", "syncJobId": "connsync_123" }`
- **Response 201**:
  `{ "artifact": { ... }, "contentText": "...", "contentBase64": null }`
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization
  or required action permissions.
- **Response 404**: external resource not found inside the organization.
- **Response 409**: connection or sync job state does not allow fetch.
- **Response 502**: provider fetch operation failed.

### POST /connectors/resources/{externalResourceId}/materialize

Fetch a provider artifact for one external resource, persist artifact metadata,
write the fetched bytes to storage, and create a connector-backed document
version.

- **Auth**: `x-api-key` with `connector_external_artifact: ["create"]`,
  `storage_object: ["create"]`, and `document_version: ["create"]`.
- **Body**:
  `{ "organizationId": "org_123", "documentId": "doc_123", "kind": "source", "syncJobId": "connsync_123" }`
- **Response 201**:
  `{ "artifact": { ... }, "storageObject": { ... }, "documentVersion": { ... } }`
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization
  or required action permissions.
- **Response 404**: external resource or document not found inside the
  organization.
- **Response 409**: connection, sync job, or document state does not allow
  materialization.
- **Response 502**: provider fetch operation failed.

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

## Evidence

Evidence routes expose the shared claim and citation ledger from
`packages/evidence`. They are intended for product packages and agents that need
to make a statement inspectable without owning citation persistence.

### POST /evidence/claims

Create an evidence claim.

- **Auth**: `x-api-key` with `organization: ["write"]`.
- **Body**:
  `{ "organizationId": "org_123", "workspaceId": "workspace_123", "claimText": "Customer data is encrypted at rest.", "claimKey": "answer.encryption", "sourceResource": { "type": "document", "id": "doc_123" } }`
- **Response 201**: created claim.
- **Response 400**: invalid request body or evidence input validation failure.
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization.
- **Response 500**: evidence repository or audit failure.

### GET /evidence/claims

List evidence claims for an organization.

- **Auth**: `x-api-key` with `organization: ["read"]`.
- **Query**: `organizationId`, optional `workspaceId`, optional
  `supportStatus`, optional `sourceResourceType` plus `sourceResourceId`,
  optional `limit`.
- **Response 200**: `{ "claims": [...], "total": 1 }`
- **Response 400**: invalid query parameters.
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization.

### GET /evidence/claims/{evidenceClaimId}

Return one evidence claim.

- **Auth**: `x-api-key` with `organization: ["read"]`.
- **Query**: `organizationId`.
- **Response 200**: evidence claim.
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization.
- **Response 404**: evidence claim not found inside the organization.

### GET /evidence/claims/{evidenceClaimId}/bundle

Return the claim read model with its citations.

- **Auth**: `x-api-key` with `organization: ["read"]`.
- **Query**: `organizationId`.
- **Response 200**: claim, citations, source-resource pointer, support status,
  and citation count.
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization.
- **Response 404**: evidence claim not found inside the organization.

### POST /evidence/claims/{evidenceClaimId}/citations

Attach a citation to an evidence claim.

- **Auth**: `x-api-key` with `organization: ["write"]`.
- **Body**:
  `{ "organizationId": "org_123", "relation": "supports", "source": { "documentId": "doc_123", "documentVersionId": "docver_123", "documentChunkId": "docchunk_123", "documentSourceSpanId": "docspan_123" }, "quoteHash": "sha256:...", "quoteText": "Customer data is encrypted at rest." }`
- **Response 201**: attached citation.
- **Response 400**: invalid body or evidence input validation failure.
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization.
- **Response 404**: claim or citation source not found inside the organization.
- **Response 409**: duplicate citation for the same claim, source, and relation.

### GET /evidence/claims/{evidenceClaimId}/citations

List citations for one evidence claim.

- **Auth**: `x-api-key` with `organization: ["read"]`.
- **Query**: `organizationId`, optional `limit`.
- **Response 200**: `{ "citations": [...], "total": 1 }`
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization.
- **Response 404**: evidence claim not found inside the organization.

### PATCH /evidence/claims/{evidenceClaimId}/support-status

Update an evidence claim support status.

- **Auth**: `x-api-key` with `organization: ["write"]`.
- **Body**:
  `{ "organizationId": "org_123", "supportStatus": "supported", "confidenceScore": 95 }`
- **Response 200**: updated claim.
- **Response 400**: invalid body or evidence input validation failure.
- **Response 401**: missing or invalid API key.
- **Response 403**: valid API key without access to the requested organization.
- **Response 404**: evidence claim not found inside the organization.
- **Response 409**: support status and confidence score did not change.
- **Response 500**: evidence repository or audit failure.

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
