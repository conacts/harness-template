# Connectors Standard

`packages/connectors` is the shared ingestion foundation for harness-built
products. It connects customer-owned external systems to the artifact pipeline
without making every product package reinvent provider connections, credential
references, health checks, sync jobs, cursors, provider errors, external
resource identity, artifact fetches, and materialization into storage and
documents.

Connectors are a reusable primitive, not a product vertical. SEC-1, proposal
workflows, close workpapers, and other product use cases should compose this
package rather than encode product semantics inside it.

## Current Status

The current implementation is stage 2: deterministic mock provider plus narrow
API/CLI smoke surfaces.

Implemented now:

- `packages/connectors` workspace registration;
- package README and local `AGENTS.md`;
- connector vocabulary constants;
- connector database schema and migration for connections, sync jobs, cursors,
  external resources, and fetched artifacts;
- Drizzle and memory repositories;
- Effect service methods for connection lifecycle, health recording, sync
  start/complete/fail, external-resource listing, and fetched-artifact
  recording;
- provider definition contract plus the deterministic `providers/mock`
  implementation;
- provider-backed service workflows for health checks, sync runs, cursor
  updates, provider error mapping, and artifact fetches;
- API routes under `/connectors` for connection, health, sync, resource, and
  artifact operations;
- API-first CLI commands under `pnpm cli connectors ...`;
- required connector audit actions and recorders;
- transaction runner coverage for audited lifecycle writes;
- unit tests, vocabulary drift tests, import-boundary tests, and DB-backed
  integration test coverage.

Intentionally absent until later stages:

- action manifest entries;
- storage or document materialization behavior;
- Google Drive OAuth or SDK code.

Stage 2 runs mock provider health, sync, and artifact fetch behavior outside
connector lifecycle transactions, then persists the durable result through
audited connector service methods. It does not mutate storage, documents,
evidence, queues, workflows, or product semantics.

## Boundary

This package should own:

- connector connection lifecycle;
- stable credential references, not credential secrets;
- provider definitions and provider-specific adapters;
- connection health checks;
- sync jobs and sync cursors;
- external resource identity and metadata;
- fetched external artifact metadata;
- provider error normalization;
- materialization orchestration into storage objects and connector-backed
  document versions once the lifecycle exists;
- package-local audit action names and recorders once connector writes are
  durable;
- package-local testing builders, factories, fakes, and later scenarios.

This package should not own:

- product-specific SEC-1, proposal, accounting, or review semantics;
- raw OAuth token storage in generic connection records;
- browser automation for connector setup or sync;
- document parsing, chunking, or source-span persistence;
- evidence claim creation, citation attachment, or support-status decisions;
- storage provider byte semantics beyond calls through `@repo/storage`;
- UI components or app process wiring.

Provider adapters should never import `@repo/documents` or `@repo/evidence`.
The connector service may compose storage and documents at a named
materialization boundary, but providers remain provider-only.

## Vocabulary

- **Connection**: an organization-scoped link to one external provider account
  or source. It stores provider id, display metadata, status, and credential
  references.
- **Credential reference**: a stable pointer to credentials owned elsewhere,
  such as a Better Auth account row or a future credential vault record.
- **Provider definition**: the package-local contract describing provider id,
  capabilities, health checks, sync behavior, fetch behavior, and test fakes.
- **External resource**: a stable representation of a provider-side object,
  such as a Google Drive file.
- **Sync cursor**: provider-specific progress state used to resume a sync
  without scanning everything each time.
- **Sync job**: a durable attempt to discover or refresh external resources for
  a connection.
- **Fetched external artifact**: the result of fetching or exporting provider
  bytes or text for one external resource.
- **Materialization**: copying a fetched artifact into `@repo/storage`, then
  creating a `@repo/documents` version with `sourceType: "connector"`.

Use `organization` for tenant ownership and authorization. Use `workspace` only
when a product flow explicitly needs to group imported resources inside an
organization workspace.

## Target Source Layout

Use the repo's package shape instead of a separate `core/` island:

```txt
packages/connectors/src/
  actions.ts
  connectors.ts
  errors.ts
  index.ts
  repository/
  service/
  audit/
  providers/
    types.ts
    mock/
    google-drive/
  testing/
```

Add each folder only when the same change adds real behavior and tests for it.
Do not create empty provider, audit, queue, tool, scenario, or transaction
folders.

## Target Product Loop

The first product-relevant loop is:

```txt
Google Drive file
  -> connector external resource
  -> fetched external artifact
  -> storage object
  -> document version
  -> parsed chunks
  -> evidence citations
```

`packages/connectors` should own the flow through document-version creation.
`packages/documents` owns parsing and chunks. `packages/evidence` owns claims,
citations, and support status. Product packages decide which imported chunks
support which product outputs.

## Provider Boundary

Provider modules keep provider-specific API behavior behind a generic provider
contract. The first provider sequence should be:

1. `providers/mock`: deterministic provider for unit tests, API smoke tests,
   and the first journey.
2. `providers/google-drive`: real Google Drive adapter with fake client tests
   and opt-in live checks only after the mock path proves the abstraction.

Provider modules may own:

- SDK client factories;
- provider request and response mappers;
- provider-specific error mapping;
- file listing, health, export, and fetch behavior;
- provider fakes used through public testing helpers.

Provider modules must not own:

- document or evidence persistence;
- product-specific file interpretation;
- app routes or CLI commands;
- raw token storage in connector records.

## Credentials

Generic connector records store references to credentials, not credentials.

Use fields like `credentialRefType` and `credentialRefId` rather than
`accessToken`, `refreshToken`, or provider secrets. A later credential resolver
can map those refs to Better Auth account rows or a dedicated credential vault.

Never pull production credentials into local worktrees. Local provider tooling
should use Vercel Development env, ignored local files, or test-only fake
credential resolvers.

## Lifecycle Direction

The first durable connector model should include these concepts:

- `connector_connection`;
- `connector_sync_job`;
- `connector_sync_cursor`;
- `connector_external_resource`;
- `connector_external_artifact`.

Implemented service methods for the first real slice:

- create connection;
- get/list connection;
- record connection health;
- check connection health through the configured provider;
- start sync job;
- complete/fail sync job;
- run provider-backed sync synchronously for API/CLI smoke loops;
- list external resources;
- record fetched external artifact;
- fetch external artifact through the configured provider.

Materialization into storage and documents remains a separate staged boundary so
provider bytes and document creation do not run inside connector lifecycle
transactions.

Read methods do not need audit. Product-visible mutations and lifecycle
transitions should emit package-local connector audit actions once persistence
exists.

## Transaction Semantics

Connector lifecycle writes should follow the same rule as documents, evidence,
AI, payments, agents, and chat: keep one authoritative state transition inside
one short transaction only when product rows and required audit must commit or
roll back together.

Provider calls, storage byte writes, storage reads, document parsing, evidence
attachment, queue publishing, workflow starts, and OAuth flows must stay outside
connector database transactions.

Likely transaction phases:

```txt
transaction: connection row -> audit connector.connection.created
provider work: health/list/fetch outside transaction
transaction: sync job terminal state + resource/artifact rows -> audit
storage work: reserve/upload outside connector transaction
documents transaction: connector-backed document version + document audit
transaction: materialization record/status -> connector audit, if owned here
```

If a later materialization method coordinates connector state and document
state, decide explicitly which package owns the authoritative transition. Do
not hide a cross-package transaction behind a provider adapter.

## Storage And Documents

Connector imports should use the storage-backed model:

```txt
reserve storage object
upload fetched artifact bytes
mark storage object available
create document version with sourceType = connector
parse through documents
```

`@repo/storage` owns object metadata and provider byte operations.
`@repo/documents` owns document version creation, parse runs, chunks, and source
spans. Connectors should call those services instead of writing their tables
directly.

The documents package currently has upload-backed helpers. Connector
materialization will likely need a generalized storage-backed document-version
helper that validates an available organization-owned storage object while
allowing `sourceType: "connector"`.

## API, CLI, And Actions

Stage 2 exposes narrow, agent-friendly API and CLI surfaces:

- create/list/get connection;
- check connection health;
- start sync;
- list external resources;
- fetch artifact;

Materialization remains deferred until storage and connector-backed document
versions exist.

API routes:

- `POST /connectors/connections`;
- `GET /connectors/connections`;
- `GET /connectors/connections/{connectionId}`;
- `POST /connectors/connections/{connectionId}/health-check`;
- `POST /connectors/connections/{connectionId}/sync`;
- `GET /connectors/resources`;
- `POST /connectors/resources/{externalResourceId}/artifact`.

CLI commands:

- `pnpm cli connectors connections create`;
- `pnpm cli connectors connections list`;
- `pnpm cli connectors connections get`;
- `pnpm cli connectors connections health-check`;
- `pnpm cli connectors sync start`;
- `pnpm cli connectors resources list`;
- `pnpm cli connectors artifacts fetch`.

Planned action ids should stay boring and capability-oriented, such as:

- `connectors.connection.create`;
- `connectors.connection.health_check`;
- `connectors.sync.start`;
- `connectors.resources.list`;
- `connectors.artifact.fetch`;
- `connectors.artifact.materialize`.

Every public mutation should either declare expected audit events or document an
explicit audit opt-out before `pnpm actions:check` treats it as closed.

## Testing Expectations

Connector tests should avoid browser automation and shared mutable provider
state.

Use:

- unit tests for validation, provider mapping, cursor behavior, and typed
  errors;
- memory repositories for fast service tests;
- fake provider clients for provider adapter tests;
- DB-backed integration tests once connector schema exists;
- audit failure and transaction rollback tests for audited lifecycle writes;
- import-boundary tests that keep providers away from documents/evidence and
  transaction runners away from provider/storage/document code;
- API route tests once routes exist;
- CLI command tests once CLI surfaces exist;
- one API-live journey using the mock provider before any live Google journey.

Live Google Drive checks should be opt-in and skipped by default. Normal CI
should not require customer credentials or remote Drive state.

## Stage Plan

Stage 0: contract and package scaffold.

Stage 1: durable connector model with repository, service, DB schema, audit,
and tests for connections, resources, sync jobs, cursors, and fetched artifacts.

Stage 2: mock provider and first API/CLI smoke surfaces without storage or
documents.

Stage 3: storage and connector-backed document materialization.

Stage 4: real Google Drive provider using the same provider contract, fake
client tests, and opt-in live diagnostics.

Stage 5: action manifest and journey closure for the mock provider ingestion
loop.

Stage 6: hardening for idempotency, deletion/tombstones, credential expiration,
rate limits, retries, large files, cursor invalidation, and workflow or queue
execution.
