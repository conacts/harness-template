# @repo/connectors

Shared ingestion foundation for harness-built products.

This package was generated with:

```sh
pnpm gen package --args name=connectors,kind=durable-primitive
```

## Package Status

`durable-primitive` (stage 6 hardening)

This package currently owns the durable connector connection, sync job, sync
cursor, external resource, fetched artifact, repository, service, audit, and DB
schema lifecycle. It also owns the generic provider contract and deterministic
mock provider used by API/CLI smoke flows. Materialization now composes
`@repo/storage` and `@repo/documents` to turn fetched artifacts into
connector-backed document versions. The Google Drive alpha provider uses the
same provider contract for health checks, file sync, text-family export/fetch,
and fake-client tests. Live Google Drive diagnostics are opt-in only.
Stage 6 hardens the loop with idempotent sync replay, full-sync tombstones,
credential health states, provider retry/backoff taxonomy, Drive rate-limit and
cursor-invalid error codes, artifact size caps, and an explicit
create-new-version re-materialization policy. Public service entrypoints also
enforce connector action authorization in `@repo/connectors`, so API, CLI,
tool, workflow, and direct package callers share the same action contract.

Read `docs/harness/connectors.md` before changing connector behavior.

## Scope

This package should own:

- connector connection lifecycle;
- credential references, not credential secrets;
- provider definitions and provider-specific adapters;
- health checks, sync jobs, sync cursors, and provider error normalization;
- external resource identity and fetched artifact metadata;
- materialization orchestration into `@repo/storage` and connector-backed
  `@repo/documents` versions;
- connector audit actions and recorders once connector writes are durable;
- package-local testing builders, factories, fakes, and later scenarios.

This package should not own product-specific SEC-1 semantics, raw OAuth token
storage, browser automation, document parsing, evidence citations, storage
provider byte semantics, HTTP routes, CLI commands, or app process wiring.

## Folder Contract

Implemented now:

```txt
packages/connectors/src/
  actions.ts
  audit/
  connectors.ts
  errors.ts
  index.ts
  providers/
    index.ts
    registry.ts
    retry.ts
    types.ts
    google-drive/
      auth.ts
      client.ts
      definition.ts
      errors.ts
      export.ts
      index.ts
      mapper.ts
      sync.ts
      testing.ts
    mock/
      client.ts
      definition.ts
      index.ts
      mapper.ts
      sync.ts
      testing.ts
  repository/
    default.ts
    drizzle.ts
    index.ts
    types.ts
  service/
    artifacts.ts
    connections.ts
    dependencies.ts
    factory.ts
    ids.ts
    index.ts
    materialization.ts
    sync-jobs.ts
    transactions/
    types.ts
    validation.ts
  testing/
    builders/
      index.ts
      connectors.ts
    factories/
      index.ts
      connectors.ts
    index.ts
    repository.ts
    service-fixtures.ts
    types.ts
```

Intentionally absent:

- `src/testing/scenarios/`;
- `src/queues/`;
- `src/tools/`;

Add each absent folder only in the same change that adds real behavior, tests,
and docs for that capability. Do not add empty capability folders.

## Target Shape

The intended package shape follows the repo standard rather than a separate
`core/` island:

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

Provider adapters should never import `@repo/documents` or `@repo/evidence`.
The connector service may compose storage and documents at a named
materialization boundary.

## First Durable Slice

The first real slice has replaced the generated starter record with:

- `connector_connection`;
- `connector_sync_job`;
- `connector_sync_cursor`;
- `connector_external_resource`;
- `connector_external_artifact`.

Implemented service methods:

- create/get/list connection;
- record connection health;
- check connection health through the configured provider;
- start/complete/fail sync job;
- run provider-backed sync;
- list external resources;
- record fetched external artifact;
- fetch external artifact through the configured provider;
- materialize a fetched artifact into storage and a connector-backed document
  version.

Public service calls for connection create/list/get/health-check,
provider-backed sync, external-resource list, artifact fetch, and artifact
materialization require an `authorization` input carrying the caller's real
`@repo/access` actor and permission grants. Route middleware remains a coarse
API-key transport gate; the package service is the durable authorization
boundary for connector actions.

`connectorServiceAccessClassifications` exhaustively records the distinction.
Action entrypoints name the connector action they enforce. Sync completion and
failure are internal workflow ports callable only by the provider workflow that
authorized and started the sync. Raw sync-job, resource, artifact, and artifact
list reads are resource-reader ports for connector-owned orchestration and
tests; they are not standalone transport actions.

Implemented transport surfaces:

- API routes under `/connectors` for connection, health, sync, resource, and
  artifact operations, including materialization;
- CLI commands under `pnpm cli connectors ...`.

Materializing fetched artifacts into storage and connector-backed documents is
kept at a named connector service boundary so provider fetches, storage bytes,
and document creation do not get hidden inside connector lifecycle
transactions.

Use the mock provider for deterministic API smoke flows. Use the Google Drive
provider with fake clients in normal tests and live credentials only through
explicit opt-in diagnostics.

## Hardening Contract

- Sync resource upserts are idempotent by `(connectionId, providerResourceId)`.
- A complete full sync may tombstone previously seen resources that are missing
  from the provider result; incremental syncs never tombstone by omission.
  Tombstoned resources are retained but are not fetchable.
- Provider failures are classified into retry/backoff categories for audit and
  failed artifact metadata.
- Google Drive maps revoked credentials to unhealthy connection health, rate
  limits to retryable provider errors, and invalid page tokens to cursor-invalid
  sync failures.
- Provider-backed sync and artifact fetch require an `active` connection;
  `pending`, `unhealthy`, `disabled`, and `deleted` connections fail before any
  provider call.
- Fetched artifact bytes are capped by the connector service before storage or
  document materialization. The default cap is 25 MiB and can be overridden in
  tests through `CreateConnectorsServiceOptions.maxArtifactBytes`.
- Re-materialization currently uses `create_new_version`: each materialization
  creates a fresh storage object and connector-backed document version.
- Connector action authorization runs in the package service before connector
  reads, lifecycle writes, provider calls, storage uploads, or document-version
  creation. Internal sync completion/failure helpers remain authorization-free
  to avoid double-authorizing provider-owned lifecycle transitions.
- Queue/workflow-backed sync remains optional wrapper behavior around the
  package service; do not add `src/queues/` until a real async runner exists.

## Target Product Loop

```txt
Google Drive file
  -> connector external resource
  -> fetched external artifact
  -> storage object
  -> document version
  -> parsed chunks
  -> evidence citations
```

`@repo/connectors` owns the flow through connector-backed document-version
creation. `@repo/documents` owns parsing. `@repo/evidence` owns claims,
citations, and support status.

## Transaction Matrix

Fill this in before adding transaction runners. Keep each row focused on one
authoritative connector state transition.

| State Transition | Service Method | Mode | Atomic Writes | External Work Outside Transaction | Tests |
| --- | --- | --- | --- | --- | --- |
| Create connection | `createConnectionEffect` | transactional | connection row, audit event | credential resolution | `service/connections.unit.test.ts`, `service.int.test.ts` |
| Record health check | `recordConnectionHealthCheckEffect` | transactional | connection health state, audit event | provider health call | `service/connections.unit.test.ts` |
| Start sync job | `startSyncJobEffect` | transactional | sync job running row, audit event | none | `service/sync-jobs.unit.test.ts` |
| Complete sync job | `completeSyncJobEffect` | transactional | sync job terminal state, cursor/resource rows, audit event | provider list/fetch calls | `service/sync-jobs.unit.test.ts`, `service.int.test.ts` |
| Fail sync job | `failSyncJobEffect` | transactional | sync job failure state, audit event | provider list/fetch calls | `service/sync-jobs.unit.test.ts` |
| Record fetched artifact | `recordFetchedArtifactEffect` | transactional after provider fetch | artifact row, audit event | provider fetch/export call | `service/artifacts.unit.test.ts` |
| Materialize artifact | `materializeArtifactEffect` | split transaction | fetched artifact row, document version audit | provider fetch/export call, storage upload, document version creation | `service/materialization.unit.test.ts`, `connectors.e2e.test.ts` |
| List resources/artifacts | `listExternalResourcesEffect`, `listExternalArtifactsEffect` | read-only | none | none | `service/artifacts.unit.test.ts`, `repository.int.test.ts` |

Mode values: `transactional`, `fail-loud/non-atomic`,
`external-work-only`, or `read-only`.

Provider calls, storage byte operations, document parsing, evidence writes,
queues, workflows, OAuth flows, and remote SDK calls must stay outside connector
database transactions.

## Testing Rails

The generated `./testing` surface contains builders and factories only. Add
`src/testing/scenarios/` after the package has a reusable connector lifecycle
graph, such as a mock-provider sync with fetched artifacts.

The first cross-package journey should use the mock provider to prove:

```txt
mock external file
  -> connector resource
  -> fetched artifact
  -> storage object
  -> connector document version
  -> parsed chunks
  -> evidence citation
```

Live Google Drive tests should be opt-in and skipped by default. Run them with
`GOOGLE_DRIVE_CONNECTOR_LIVE=1 GOOGLE_DRIVE_CONNECTOR_ACCESS_TOKEN=... pnpm --filter @repo/connectors test:live`.

The default cross-package journey is
`connectors.mock-materialization-evidence`. It exercises the mock provider
through the API:

```txt
mock Drive file
  -> connector resource
  -> fetched artifact
  -> storage object
  -> connector document version
  -> parsed chunks
  -> evidence citation
```

## Stage Plan

1. Stage 0: contract and package scaffold.
2. Stage 1: durable connector model, audit, repository, service, DB schema, and
   tests.
3. Stage 2: mock provider plus narrow API/CLI smoke surfaces.
4. Stage 3: storage and connector-backed document materialization.
5. Stage 4: real Google Drive provider with fake client tests and opt-in live
   diagnostics.
6. Stage 5: connector action manifest and expanded journey/action closure.
7. Stage 6: hardening for idempotency, deletion, credential expiration, rate
   limits, retries, large files, re-materialization policy, and optional async
   execution wrappers.
