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

The current implementation is stage 6: deterministic mock provider,
storage/document materialization through the connector service, Google Drive
provider alpha, API/CLI/action/journey closure, and selective hardening around
sync replay, tombstones, provider failures, file caps, and materialization
policy.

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
- `providers/google-drive` alpha with a REST client, Better Auth account
  credential resolver, file/resource mapper, health check, file sync, text
  export/fetch behavior, provider error mapping, and fake-client tests;
- provider-backed service workflows for health checks, sync runs, cursor
  updates, provider error mapping, and artifact fetches;
- API routes under `/connectors` for connection, health, sync, resource, and
  artifact operations;
- API-first CLI commands under `pnpm cli connectors ...`;
- connector action manifest entries wired into root `actions:check` coverage;
- cross-package `connectors.mock-materialization-evidence` journey proving the
  mock-provider import loop through storage, documents, parsing, and evidence;
- connector-owned materialization from fetched artifact to organization storage
  object to `sourceType: "connector"` document version;
- idempotent sync resource replay and complete-full-sync tombstones for missing
  provider resources;
- provider retry/backoff classification in failed sync/artifact metadata;
- Google Drive rate-limit, cursor-invalid, and credential-revoked provider
  error mapping;
- connector-owned fetched artifact size caps;
- explicit `create_new_version` re-materialization policy;
- connector action authorization in the package service before connector reads,
  lifecycle writes, provider calls, storage uploads, or connector-backed
  document version creation;
- required connector audit actions and recorders;
- transaction runner coverage for audited lifecycle writes;
- unit tests, vocabulary drift tests, import-boundary tests, and DB-backed
  integration test coverage.

Intentionally absent until later stages:

- browser-based Google Drive OAuth setup;
- Google Drive binary/PDF/OCR artifact handling;
- live Google Drive checks in default CI.

Stage 6 runs provider health, sync, artifact fetch, and materialization behavior
outside connector lifecycle transactions. The materialization boundary uses
`@repo/storage` for bytes and `@repo/documents` for connector-backed document
versions. It still does not create evidence, queues, workflows, or product
semantics. The default journey composes `@repo/evidence` after parsing to prove
the citation path without making connectors product-specific.

## Hardening

Stage 6 keeps hardening package-owned and deterministic:

- Resource replay is idempotent. Repeating the same provider resource in a sync
  updates the existing `connector_external_resource` row instead of creating a
  duplicate.
- External-resource lists are live views ordered by
  `(lastSeenAt, updatedAt, id)` descending. Because sync replay may change the
  first two fields, callers must not treat an earlier list position as a stable
  snapshot or pagination cursor.
- Tombstones are opt-in from a complete full sync. Provider workflows enable
  them only when the provider result says the scan is complete, so partial
  paginated full syncs do not delete unseen pages. Deleted resources are
  retained for audit/history and are not fetchable.
- Provider errors are classified as credentials, rate limit, cursor invalid,
  capacity, validation, resource, remote, or unknown. The classification records
  retryability, backoff strategy, and max attempts in failed lifecycle metadata.
- Google Drive health checks return an unhealthy connection state for expired,
  missing, revoked, or unsupported credentials. Rate limits are retryable
  provider errors. Invalid Drive page tokens fail the sync as cursor invalid.
  Provider-backed sync and artifact fetch require an `active` connection so
  `pending`, `unhealthy`, `disabled`, and `deleted` connections fail on local
  lifecycle state before invoking a provider.
- The connector service enforces a fetched artifact byte cap before
  materialization. The default cap is 25 MiB and package tests can override it
  with `CreateConnectorsServiceOptions.maxArtifactBytes`. Oversized fetches
  record a failed connector artifact and do not write storage objects or
  document versions.
- Public connector service entrypoints require connector action authorization
  carrying the caller's real access actor and permission grants. API route
  middleware remains a coarse transport gate, but service methods enforce
  stable connector action ids before durable reads, connector writes, provider
  calls, storage uploads, or connector-backed document version creation.
- Re-materialization policy is explicit and currently limited to
  `create_new_version`, which creates a fresh storage object and connector
  document version for each materialization.
- Materialization validates the caller-supplied target through the Documents
  organization-scoped resource reader immediately after Connector action
  authorization and before provider fetch, fetched-artifact persistence/audit,
  or Storage reservation/upload. Missing and foreign targets share the same
  typed Connector failure and leave none of those side effects.
- Queue or workflow-backed sync should wrap the existing service/action
  boundary when a real async runner is introduced. Do not add empty connector
  queue folders before that behavior exists.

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
  document versions;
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
2. `providers/google-drive`: real Google Drive adapter using the same contract,
   fake client tests in normal CI, and opt-in live checks only.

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
`accessToken`, `refreshToken`, or provider secrets. The Google Drive alpha maps
`better_auth_account` refs to Better Auth account rows at provider-call time,
but only when the account is owned by the connector connection's
`createdByUserId` and that user is still a member of the connection
organization. A later credential resolver can add a dedicated credential vault
or explicit shared credential grant.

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

Public service calls for connection create/list/get/health-check,
provider-backed sync, external-resource list, artifact fetch, and artifact
materialization must include `authorization` with a normalized `@repo/access`
actor plus permission grants. Internal lifecycle completion/failure helpers stay
authorization-free so provider workflows do not double-authorize terminal state
updates they own.

`connectorServiceAccessClassifications` makes this boundary exhaustive.
Action-facing methods name the connector action enforced in the service. Sync
completion/failure are internal workflow ports restricted to the provider
workflow that authorized and started the sync. Raw sync-job/resource/artifact
reads are resource-reader ports restricted to connector-owned orchestration or
tests, which must retain organization ownership and the enclosing action's
authorization.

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

`createConnectorsService` exposes three explicit Connector-owner persistence
modes:

- omitting `persistenceMode` or selecting `"database"` constructs the Connector
  and required Audit repositories from one database transaction executor;
- selecting `"direct"` explicitly permits a standalone Audit service or
  Connector repository resolver and remains fail-loud/non-atomic, so a
  Connector write may remain after a later audit failure; and
- selecting `"custom-transaction"` requires a caller-owned lifecycle runner
  plus a stable root `getRepository` resolver. The runner supplies its
  transaction-scoped Connector repository and Audit service; a standalone
  `audit` override is rejected. The root resolver must reflect the same logical
  store used by the runner because provider workflows read Connector ownership
  state outside lifecycle callbacks. The caller owns, tests, and documents the
  custom runner's atomicity.

Repository or Audit overrides without an explicit non-default mode are rejected;
their presence never infers a rollback downgrade. Provider definitions,
Documents, Storage, id factories, clocks, and artifact limits remain common
composition options and do not select Connector owner persistence.

Provider health, sync, and fetch calls, storage byte writes and reads, Documents
service calls, document parsing, evidence attachment, queue publishing,
workflow starts, and OAuth flows must stay outside Connector lifecycle
transactions in every mode.

Implemented lifecycle phases:

```txt
transaction: connection row -> audit connector.connection.created
provider work: health/list/fetch outside transaction
transaction: sync job terminal state + resource/artifact rows -> audit
storage work: reserve/upload outside connector transaction
documents persistence: connector-backed document version + document audit
transaction: materialization record/status -> connector audit, if owned here
```

When the Connector service lazily constructs its default Documents dependency,
it selects `persistenceMode: "database"` so Documents creates its own
transaction-bound audit service. Connector audit is not forwarded as an
implicit Documents persistence selector. A caller that intentionally needs a
shared custom audit or repository must construct a Documents service with
`persistenceMode: "custom-transaction"` or `"direct"` and inject that service
into Connectors.

If a later materialization method coordinates connector state and document
state, decide explicitly which package owns the authoritative transition. Do
not hide a cross-package transaction behind a provider adapter. Connector
lifecycle writes and document lifecycle writes remain separate owner
persistence boundaries. When both selected modes are transactional, each owner
uses its own transaction.

## Storage And Documents

Connector imports should use the storage-backed model:

```txt
validate target document through Documents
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

The documents package exposes a generalized storage-backed document-version
helper that validates an available organization-owned storage object while
allowing `sourceType: "upload"` or `sourceType: "connector"`. Connectors use
that helper after upload completion and before any parsing or evidence work.

## API, CLI, And Actions

The connector API and CLI expose narrow, agent-friendly surfaces:

- create/list/get connection;
- check connection health;
- start sync;
- list external resources;
- fetch artifact;
- materialize artifact into storage and a connector-backed document version.

API routes:

- `POST /connectors/connections`;
- `GET /connectors/connections`;
- `GET /connectors/connections/{connectionId}`;
- `POST /connectors/connections/{connectionId}/health-check`;
- `POST /connectors/connections/{connectionId}/sync`;
- `GET /connectors/resources`;
- `POST /connectors/resources/{externalResourceId}/artifact`;
- `POST /connectors/resources/{externalResourceId}/materialize`.

CLI commands:

- `pnpm cli connectors connections create`;
- `pnpm cli connectors connections list`;
- `pnpm cli connectors connections get`;
- `pnpm cli connectors connections health-check`;
- `pnpm cli connectors sync start`;
- `pnpm cli connectors resources list`;
- `pnpm cli connectors artifacts fetch`;
- `pnpm cli connectors artifacts materialize`.

Planned action ids should stay boring and capability-oriented, such as:

- `connectors.connection.create`;
- `connectors.connection.health_check`;
- `connectors.sync.start`;
- `connectors.resources.list`;
- `connectors.artifact.fetch`;
- `connectors.artifact.materialize`.

Every public mutation should either declare expected audit events or document an
explicit audit opt-out before `pnpm actions:check` treats it as closed.

The implemented action manifest lives at `packages/connectors/src/actions.ts`
and declares structured API and CLI surfaces for the connector routes and
commands. The default journey id is `connectors.mock-materialization-evidence`.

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
- persistence-composition tests for zero-option database behavior, explicit
  direct retained-write behavior, custom-runner selection with an aligned root
  repository, and invalid untyped combinations;
- import-boundary tests that keep providers away from documents/evidence and
  transaction runners away from provider/storage/document code;
- API route tests once routes exist;
- CLI command tests once CLI surfaces exist;
- one API-live journey using the mock provider before any live Google journey.

Live Google Drive checks should be opt-in and skipped by default. Normal CI
should not require customer credentials or remote Drive state. Google Drive
adapter coverage should use fake clients unless a test is explicitly marked as
live and gated behind `GOOGLE_DRIVE_CONNECTOR_LIVE=1`. Run live diagnostics
with `GOOGLE_DRIVE_CONNECTOR_LIVE=1 GOOGLE_DRIVE_CONNECTOR_ACCESS_TOKEN=... pnpm --filter @repo/connectors test:live`.

## Stage Plan

Stage 0: contract and package scaffold.

Stage 1: durable connector model with repository, service, DB schema, audit,
and tests for connections, resources, sync jobs, cursors, and fetched artifacts.

Stage 2: mock provider and first API/CLI smoke surfaces without storage or
documents.

Stage 3: storage and connector-backed document materialization.

Stage 4: real Google Drive provider using the same provider contract, fake
client tests, and opt-in live diagnostics.

Stage 5: connector action manifest and expanded journey/action closure for the
mock provider ingestion loop.

Stage 6: hardening for idempotency, deletion/tombstones, credential expiration,
rate limits, retries, large files, cursor invalidation, re-materialization
policy, and optional workflow or queue wrappers.
