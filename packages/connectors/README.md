# @repo/connectors

Shared ingestion foundation for harness-built products.

This package was generated with:

```sh
pnpm gen package --args name=connectors,kind=durable-primitive
```

## Package Status

`durable-primitive` (stage 0 scaffold)

This package currently defines the connector boundary and a compiling starter
shape. The generated service/repository lifecycle is temporary scaffolding, not
the final connector model. Replace it with the real connection, sync,
external-resource, artifact-fetch, and materialization lifecycle before adding
product consumers.

Read `docs/harness/connectors.md` before changing connector behavior.

## Scope

This package should own:

- connector connection lifecycle;
- credential references, not credential secrets;
- provider definitions and provider-specific adapters;
- health checks, sync jobs, sync cursors, and provider error normalization;
- external resource identity and fetched artifact metadata;
- materialization orchestration into `@repo/storage` and connector-backed
  `@repo/documents` versions once the lifecycle exists;
- connector audit actions and recorders once connector writes are durable;
- package-local testing builders, factories, fakes, and later scenarios.

This package should not own product-specific SEC-1 semantics, raw OAuth token
storage, browser automation, document parsing, evidence citations, storage
provider byte semantics, HTTP routes, CLI commands, or app process wiring.

## Folder Contract

Generated now:

```txt
packages/connectors/src/
  errors.ts
  index.ts
  repository/
    index.ts
    memory.ts
    types.ts
  service/
    factory.ts
    index.ts
    types.ts
  testing/
    builders/
      index.ts
      connectors.ts
    factories/
      index.ts
      connectors.ts
    index.ts
    types.ts
```

Intentionally absent:

- `src/connectors.ts`;
- `src/actions.ts`;
- `src/audit/`;
- `src/providers/`;
- `src/testing/scenarios/`;
- `src/queues/`;
- `src/tools/`;
- `src/service/transactions/`;
- DB schema, migrations, and Drizzle repository.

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

The first real slice should replace the generated starter record with:

- `connector_connection`;
- `connector_sync_job`;
- `connector_sync_cursor`;
- `connector_external_resource`;
- `connector_external_artifact`.

Expected service methods:

- create/get/list connection;
- check connection health;
- start/complete/fail sync job;
- list external resources;
- fetch external artifact;
- materialize fetched artifact into storage and documents.

Use the mock provider before Google Drive so tests and API smoke flows are
deterministic.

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
| Create connection | TODO | transactional | connection row, audit event | credential resolution | TODO |
| Record health check | TODO | fail-loud/non-atomic or transactional | connection health state, audit event | provider health call | TODO |
| Start sync job | TODO | transactional | sync job running row, audit event | none | TODO |
| Complete sync job | TODO | transactional | sync job terminal state, cursor/resource rows, audit event | provider list/fetch calls | TODO |
| Fail sync job | TODO | transactional | sync job failure state, audit event | provider list/fetch calls | TODO |
| Fetch artifact | TODO | transactional after provider fetch | artifact row, audit event | provider fetch/export call | TODO |
| Materialize artifact | TODO | split transaction | connector materialization state, audit event | storage upload, document version creation | TODO |
| List resources | TODO | read-only | none | none | TODO |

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

Live Google Drive tests should be opt-in and skipped by default.

## Stage Plan

1. Stage 0: contract and package scaffold.
2. Stage 1: durable connector model, audit, repository, service, DB schema, and
   tests.
3. Stage 2: mock provider plus narrow API/CLI smoke surfaces.
4. Stage 3: storage and connector-backed document materialization.
5. Stage 4: real Google Drive provider with fake client tests and opt-in live
   diagnostics.
6. Stage 5: action manifest, OpenAPI, CLI, and journey closure.
7. Stage 6: hardening for idempotency, deletion, credential expiration, rate
   limits, retries, large files, and async execution.
