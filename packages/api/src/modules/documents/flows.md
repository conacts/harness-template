# Documents API Flows

This file documents the transport-level flows owned by the documents API
adapter. Durable document behavior lives in `packages/documents`.

## Create Document

```mermaid
sequenceDiagram
  participant Client
  participant Route as "documents route"
  participant Service as "documents API service"
  participant Docs as "packages/documents"
  participant Repo as "documents repository"
  participant DB as "Postgres"
  participant Audit as "packages/audit"

  Client->>Route: "POST /documents"
  Route->>Route: "require x-api-key with organization:write"
  Route->>Service: "createDocumentEffect(actor, body)"
  Service->>Service: "assert organization access"
  Service->>Docs: "createDocumentEffect"
  Docs->>Repo: "createDocumentEffect"
  Repo->>DB: "insert document"
  DB-->>Repo: "document row"
  Repo-->>Docs: "document record"
  Docs->>Audit: "record document.created"
  Audit->>DB: "insert audit_event"
  DB-->>Audit: "audit row"
  Audit-->>Docs: "audit event"
  Docs-->>Service: "document record"
  Service-->>Route: "document response"
  Route-->>Client: "201 JSON"
```

## Parse Pasted Text

```mermaid
sequenceDiagram
  participant Client
  participant Route as "documents route"
  participant Service as "documents API service"
  participant Docs as "packages/documents"
  participant Parser as "plain text parser"
  participant DB as "Postgres"
  participant Audit as "packages/audit"

  Client->>Route: "POST /documents/versions/{id}/parse/text"
  Route->>Route: "require x-api-key with organization:write"
  Route->>Service: "parseTextVersionEffect(actor, params, body)"
  Service->>Service: "assert organization access"
  Service->>Docs: "getDocumentVersionEffect"
  Docs->>DB: "select document_version"
  DB-->>Docs: "version row"
  Docs-->>Service: "version record"
  Service->>Service: "verify submitted text checksum"
  Service->>Docs: "startParseRunEffect"
  Docs->>DB: "insert document_parse_run"
  Docs->>Audit: "record document.parse.started"
  Audit->>DB: "insert audit_event"
  Service->>Parser: "parseEffect(contentText)"
  Parser-->>Service: "chunks + source spans"
  Service->>Docs: "completeParseRunEffect"
  Docs->>DB: "insert chunks and source spans"
  Docs->>DB: "update parse_run completed"
  Docs->>Audit: "record document.parse.completed"
  Audit->>DB: "insert audit_event"
  Docs-->>Service: "completed parse result"
  Service-->>Route: "parse response"
  Route-->>Client: "200 JSON"
```

## Uploaded Text Version

```mermaid
sequenceDiagram
  participant Client
  participant Route as "documents route"
  participant Service as "documents API service"
  participant Storage as "packages/storage"
  participant Docs as "packages/documents"
  participant Parser as "selected text parser"
  participant DB as "Postgres"
  participant Audit as "packages/audit"

  Client->>Route: "POST /documents/{id}/versions/uploads/text"
  Route->>Route: "require x-api-key with organization:write"
  Route->>Service: "createUploadedTextVersionEffect(actor, body)"
  Service->>Service: "assert organization access"
  Service->>Docs: "getDocumentEffect"
  Docs->>DB: "select document"
  Service->>Storage: "reserveStorageObjectEffect(text/plain | Markdown | CSV)"
  Storage->>DB: "insert pending storage_object"
  Service->>Storage: "uploadReservedStorageObjectEffect(contentText)"
  Storage->>Storage: "write bytes through provider"
  Storage->>DB: "mark storage_object available"
  Service->>Docs: "createUploadDocumentVersionEffect"
  Docs->>Storage: "get organization-owned available object"
  Docs->>DB: "insert upload document_version"
  Docs->>Audit: "record document.version.created"
  Route-->>Client: "201 storage object + version"

  Client->>Route: "POST /documents/versions/{versionId}/parse/uploaded-text"
  Route->>Service: "parseUploadedTextVersionEffect(actor, body)"
  Service->>Docs: "parseUploadedTextDocumentVersionEffect"
  Docs->>DB: "insert document_parse_run"
  Docs->>Audit: "record document.parse.started"
  Docs->>Storage: "readStorageObjectTextEffect"
  Storage-->>Docs: "text content"
  Docs->>Docs: "select parser from version content type"
  Docs->>Parser: "parseEffect(contentText)"
  Docs->>DB: "insert chunks/source spans and complete run"
  Docs->>Audit: "record document.parse.completed"
  Route-->>Client: "200 parse response"
```

## Storage-Backed Text Parse

```mermaid
sequenceDiagram
  participant Client
  participant Route as "documents route"
  participant Service as "documents API service"
  participant Docs as "packages/documents"
  participant Storage as "packages/storage"
  participant Parser as "selected text parser"
  participant DB as "Postgres"
  participant Audit as "packages/audit"

  Client->>Route: "POST /documents/versions/{versionId}/parse/storage-backed-text"
  Route->>Route: "require x-api-key with organization:write"
  Route->>Service: "parseStorageBackedTextVersionEffect(actor, body)"
  Service->>Service: "assert organization access"
  Service->>Docs: "parseStorageBackedTextDocumentVersionEffect"
  Docs->>DB: "select upload or connector document_version"
  Docs->>DB: "insert document_parse_run"
  Docs->>Audit: "record document.parse.started"
  Docs->>Storage: "readStorageObjectTextEffect"
  Storage-->>Docs: "text content"
  Docs->>Docs: "select parser from version content type"
  Docs->>Parser: "parseEffect(contentText)"
  Docs->>DB: "insert chunks/source spans and complete run"
  Docs->>Audit: "record document.parse.completed"
  Route-->>Client: "200 parse response"
```

## Parser Failure

```mermaid
sequenceDiagram
  participant Service as "documents API service"
  participant Docs as "packages/documents"
  participant Parser as "selected parser"
  participant DB as "Postgres"
  participant Audit as "packages/audit"

  Service->>Docs: "startParseRunEffect"
  Docs->>DB: "insert running parse_run"
  Docs->>Audit: "record document.parse.started"
  Service->>Parser: "parseEffect(contentText)"
  Parser-->>Service: "typed parser failure"
  Service->>Docs: "failParseRunEffect"
  Docs->>DB: "update parse_run failed"
  Docs->>Audit: "record document.parse.failed"
  Service-->>Service: "return original parser failure"
```

## Transaction Boundary

Document lifecycle writes and required audit writes are transactional on the
default DB-backed path. Document creation, version creation, parse-run start,
parse completion, and parse failure commit or roll back with their matching
audit event. Storage reads, parser execution, AI extraction, queue publishing,
workflow starts, and provider calls stay outside the transaction boundary.
