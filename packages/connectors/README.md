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

## First useful operation

Use the real Connector service through its package-owned memory fixture,
explicitly inject the deterministic mock provider, and let the Vitest caller
own the Effect runtime:

```ts
import { assert, it } from "@effect/vitest"
import { createMockConnectorProviderDefinition } from "@repo/connectors"
import {
  createConnectorAuthorization,
  createTestConnectorsService,
} from "@repo/connectors/testing"
import { Effect } from "effect"

it.effect("activates a connector after a successful health check", () =>
  Effect.gen(function* () {
    const organizationId = "org_first_use"
    const authorization = createConnectorAuthorization(organizationId)
    const { persistenceMode, service } = createTestConnectorsService({
      providers: [createMockConnectorProviderDefinition()],
    })

    const pending = yield* service.createConnectionEffect({
      authorization,
      credentialRef: {
        id: "fixture_first_use",
        type: "test_fixture",
      },
      displayName: "First-use fixture",
      organizationId,
      providerId: "mock",
    })
    const active = yield* service.checkConnectionHealthEffect({
      authorization,
      connectionId: pending.id,
      organizationId,
    })

    assert.strictEqual(persistenceMode, "direct")
    assert.strictEqual(pending.status, "pending")
    assert.strictEqual(active.status, "active")
  })
)
```

The fixture still exercises the package's authorization, validation, provider
registry, connection lifecycle, and required audit behavior. Creation stores a
credential reference, not a provider secret, and records
`connector.connection.created`. The health check calls only the configured
in-process mock, performs no provider network or SDK work, records
`connector.connection.health.checked`, and transitions the connection from
`pending` to `active`. This path does not use a database, queue, storage object,
or document.

`createTestConnectorsService` deliberately selects `persistenceMode: "direct"`
and captures one process-local Connector repository and one Audit repository
for the fixture lifetime. Its resolvers reuse those stable stores, records
disappear with the fixture, and it does not reproduce database transaction
rollback. Direct mode still fails loudly when required audit fails, but a
Connector write completed before that failure may remain. The provider health
call stays outside the Connector lifecycle write boundary. With the default
database-backed service, the resulting connection health update and its
required audit event commit or roll back together after that provider call.
`it.effect` is the boundary that executes these lazy Effects; the Connector
package does not own a hidden runtime.

## Connector Owner Persistence

`createConnectorsService` makes the persistence semantics for Connector-owned
rows and required Connector audit explicit:

| Mode | Construction | Connector owner guarantee |
| --- | --- | --- |
| `database` | Omit `persistenceMode` or select `"database"` explicitly. Standalone `audit`, `getRepository`, and lifecycle-runner overrides are rejected. | The package constructs the Connector and Audit repositories from one database transaction executor, so the owner row changes and required audit commit or roll back together. |
| `direct` | Select `"direct"` explicitly. The caller may supply a standalone Audit service or Connector repository resolver, but not a lifecycle runner. | Calls remain typed and fail loudly, but no lifecycle transaction is opened and an earlier Connector write may remain after a later audit failure. Repository resolvers must return one stable logical store for the service lifetime. |
| `custom-transaction` | Select `"custom-transaction"` and supply both `runLifecycleTransactionEffect` and a stable root `getRepository` resolver. Do not supply a standalone Audit service. | The runner supplies its transaction-scoped Connector repository and Audit service. The root resolver must reflect the same logical store for reads around provider work. The caller owns, tests, and documents any atomicity claim. |

Provider definitions, Documents, Storage, id factories, clocks, and size limits
are orchestration or deterministic-behavior options; supplying them does not
change Connector owner persistence. Provider health, sync, and fetch calls,
Storage operations, and Documents operations always stay outside Connector
lifecycle transactions.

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

## Materialization Durability Contract

`materializeArtifactEffect` is a connector-owned orchestration boundary, not
one cross-package transaction. Each phase keeps its authoritative state and
failure semantics with the package that owns that resource:

### Default Documents composition

The `persistenceMode` passed to `createConnectorsService` controls only
Connector-owned lifecycle rows and Connector audit. When Connectors lazily
constructs its Documents dependency, it separately lets Documents select
`persistenceMode: "database"` and create the audit service bound to that
Documents transaction. It never forwards Connector audit as an implicit
Documents persistence selector. Connector lifecycle audit and Documents
lifecycle audit remain owned by their respective packages.

An injected `documents` service keeps the persistence mode selected by its
caller. A caller that intentionally shares a custom audit or repository must
construct that service with `persistenceMode: "custom-transaction"` or
`"direct"` before injecting it. This does not create a cross-package
transaction: Connector and Documents lifecycle writes remain separate owner
persistence boundaries. When both selected modes are transactional, each owner
uses its own transaction.

| Phase | Authoritative owner | Durable result |
| --- | --- | --- |
| Authorize | `@repo/connectors` | Connector access is checked before owner validation or provider work. |
| Validate the target | `@repo/documents` | The caller-supplied document is read with the effective organization before the provider or Storage is resolved or invoked. Missing and foreign targets fail through the same Connector materialization error without a provider fetch, fetched-artifact row/audit, Storage, version, or version-audit side effect. |
| Fetch | `@repo/connectors` | The provider fetch runs only after target validation. The fetched artifact row and required `connector.artifact.fetched` audit event commit or roll back together. |
| Reserve and upload bytes | `@repo/storage` | An organization-owned storage object moves through the storage lifecycle. Provider bytes and storage metadata are deliberately non-atomic and follow the reconciliation contract in `docs/harness/storage.md`. |
| Create the connector version | `@repo/documents` | After storage validation, an immutable `sourceType: "connector"` document version and required `document.version.created` audit event use the injected Documents service's persistence mode. The default database composition commits or rolls them back together. |
| Compensate a version failure | `@repo/connectors` orchestrating `@repo/storage` | Connectors synchronously asks storage to delete the uploaded object. Success leaves a storage tombstone; failure returns both causes and the storage object id for repair. |
| Parse and cite | `@repo/documents`, then `@repo/evidence` | Parsing, chunks, source spans, claims, and citations occur after materialization and are not part of this operation. |

Provider fetches, byte operations, and document service calls never run inside
a connector lifecycle transaction. There is no connector materialization row
or cross-package rollback that can make those external phases atomic.

### Rematerialization, idempotency, and retries

`create_new_version` is the only supported re-materialization policy. Omitting
the input selects that policy. Every successful call creates a new storage
object and immutable connector-backed document version, even when the provider
resource, fetched bytes, and target document match an earlier call.
Materialization is therefore append-only, not idempotent across client retries.

Use these retry rules:

| Last proven outcome | Retry contract |
| --- | --- |
| Authorization, provider fetch, or body validation failed before a storage reservation | Retry only when the typed error or provider classification permits it. No materialization storage object or document version exists. |
| Storage reported an upload or metadata-transition failure | The in-process `ConnectorsMaterializationError.storageObjectId` identifies the reserved object; API and CLI failures return the same non-secret value as `details.storageObjectId` without serializing the nested cause. Preserve it and follow the storage reconciliation matrix. Do not blindly upload again while provider bytes or metadata state are ambiguous. |
| Document-version creation failed and foreground deletion succeeded | The failed attempt left a deleted storage tombstone and no version. A new call may start a fresh append-only attempt. |
| Document-version creation and foreground deletion both failed | The returned `cleanupStorageObjectAfterDocumentVersionFailure` error exposes `storageObjectId` and preserves the materialization and cleanup causes. Reconcile that object before retrying. |
| The call succeeded, or the response was lost after success | Treat the version as potentially committed. Repeating the call intentionally creates another version; callers that need exactly-once behavior must first read their durable document state or introduce a separately reviewed idempotency ledger. |

### Foreground cleanup and durable compensation

The synchronous delete after document-version failure is foreground cleanup.
It minimizes ordinary orphaning but is not a durable compensation mechanism.
The storage package owns provider/database reconciliation facts; connectors
owns deciding whether its product workflow can accept operator repair.

No connector cleanup record, queue, workflow, cron, or outbox exists today. A
product that cannot tolerate operator repair must add a focused connector-owned
compensation record before dispatching cleanup, then have an explicit worker or
workflow reconcile that record. Do not infer reliable cleanup from a returned
error, and do not add a generic storage queue to hide product ownership.

### Audit and proof map

The current audit guarantee follows authoritative writes rather than pretending
the complete orchestration or every persistence mode is atomic:

- artifact fetch success or failure records `connector.artifact.fetched` with
  the Connector artifact row through the selected Connector lifecycle runner.
  The default database mode commits or rolls those writes back together,
  direct mode is fail-loud/non-atomic, and a custom runner has only the
  atomicity its caller proves;
- successful connector-backed version creation records
  `document.version.created` with the immutable version in one documents
  transaction when the selected Documents service is transactional;
- storage reservation, upload, delete, and reconciliation do not claim a
  standalone product audit event; and
- a post-fetch materialization failure is returned as a typed
  `ConnectorsMaterializationError`. There is no durable connector failure event
  after a successful fetch because no connector materialization lifecycle
  record exists. A future requirement for durable failure history must add that
  owned lifecycle explicitly rather than treating the fetched-artifact event as
  proof of materialization success or failure.

| Proof | Boundary covered |
| --- | --- |
| `service/persistence.unit.test.ts` | Explicit direct retained-write semantics, custom-runner selection with an aligned root repository, and invalid persistence combinations. |
| `service/transactions/import-boundary.unit.test.ts` | Provider, Documents, Storage, and materialization dependencies stay out of Connector transaction runners. |
| `service/materialization.unit.test.ts` | Successful storage/document linkage, `create_new_version`, agent action delegation, foreground cleanup success, and composed cleanup-failure evidence. |
| `service.int.test.ts` | Default database-mode Connector/audit commit and rollback, DB-backed action authorization, and independently persisted connector document-version linkage. |
| `packages/journeys/src/journeys/connectors.e2e.test.ts` | API-live mock-provider flow through storage, parsing, evidence, and the connector/document audit events. |

This proof intentionally does not claim exactly-once client retries, durable
cleanup dispatch, or post-fetch failure audit history. Those guarantees require
new owned durable state and a separately reviewed implementation issue.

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

## Lifecycle Boundary Matrix

Each row stays focused on one authoritative Connector state transition. “Writes
passed to the lifecycle runner” describes ownership and co-location, not an
atomicity guarantee for every selected mode: `database` is atomic by default,
`direct` is fail-loud/non-atomic, and `custom-transaction` has only the
guarantees established by its caller.

| State Transition | Service Method | Owner boundary | Writes passed to the lifecycle runner | External Work Outside Boundary | Tests |
| --- | --- | --- | --- | --- | --- |
| Create connection | `createConnectionEffect` | Connector lifecycle | connection row, required audit event | none; provider credentials are resolved only by provider workflows | `service/connections.unit.test.ts`, `service.int.test.ts` |
| Record health check | `recordConnectionHealthCheckEffect` | Connector lifecycle after provider work | connection health state, required audit event | provider health call | `service/connections.unit.test.ts` |
| Start sync job | `startSyncJobEffect` | Connector lifecycle before provider work | sync job running row, required audit event | provider sync call | `service/sync-jobs.unit.test.ts` |
| Complete sync job | `completeSyncJobEffect` | Connector lifecycle after provider work | sync job terminal state, cursor/resource rows, required audit event | provider list/fetch calls | `service/sync-jobs.unit.test.ts`, `service.int.test.ts` |
| Fail sync job | `failSyncJobEffect` | Connector lifecycle after provider work | sync job failure state, required audit event | provider list/fetch calls | `service/sync-jobs.unit.test.ts` |
| Record fetched artifact | `recordFetchedArtifactEffect` | Connector lifecycle after provider work | artifact row, required audit event | provider fetch/export call | `service/artifacts.unit.test.ts` |
| Materialize artifact | `materializeArtifactEffect` | Separate Connector, Storage, and Documents owner boundaries | Connector artifact + Connector audit through the selected Connector runner; document version + document audit through the selected Documents runner | provider fetch/export call, Storage upload/delete, Documents calls | `service/materialization.unit.test.ts`, `service.int.test.ts`, `connectors.e2e.test.ts` |
| List resources/artifacts | `listExternalResourcesEffect`, `listExternalArtifactsEffect` | Read only | none | none | `service/artifacts.unit.test.ts`, `repository.int.test.ts` |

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
