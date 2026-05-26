# Connectors Package Rules

`packages/connectors` owns shared ingestion primitives for customer-owned
external systems.

Package status: stage 2 mock provider and API/CLI smoke loop.

## Read First

- `README.md` in this package.
- `docs/harness/connectors.md` before changing connector behavior.
- `docs/harness/artifact-workflow-kernel.md` before changing ingestion loops.
- `docs/harness/storage.md` before materializing fetched artifacts into
  storage objects.
- `docs/harness/documents.md` before creating connector-backed document
  versions.
- `docs/harness/evidence.md` before composing imported chunks into citations.
- `docs/harness/transactional-lifecycle-process.md` before adding connector
  transactions.
- `docs/harness/provider-services.md` before adding provider-backed operations.
- `docs/harness/api.md` and `docs/harness/cli.md` before adding transport
  surfaces.

## Current Shape

Implemented now:

- `src/connectors.ts`;
- `src/audit/`;
- `src/providers/types.ts`;
- `src/providers/registry.ts`;
- `src/providers/mock/`;
- `src/service/` lifecycle operations;
- `src/service/transactions/`;
- `src/repository/` Drizzle/default repository;
- `src/testing/builders/`;
- `src/testing/factories/`;
- `src/testing/repository.ts`;
- `src/testing/types.ts`;
- `src/testing/index.ts`;
- DB schema, migration, and repository integration tests.

Intentionally absent until real behavior exists:

- `src/actions.ts`;
- `src/testing/scenarios/`;
- `src/queues/`;
- `src/tools/`;
- storage/document materialization behavior.

The Stage 2 service runs provider health, sync, and fetch work outside
connector lifecycle transactions, then records durable state through audited
service methods. Storage byte operations, document creation, and evidence
citation work still belong to later stages or composing packages.

## Do

- Keep connector-owned behavior in this package; routes and app process wiring
  belong outside it.
- Store stable credential references, not OAuth tokens or provider secrets, in
  generic connector records.
- Keep provider-specific SDK behavior under `src/providers/<provider>/` once
  providers exist.
- Add the mock provider before the real Google Drive provider.
- Use Effect for service behavior, dependency access, provider IO, and typed
  failures.
- Keep package-owned audit action names and recorders under `src/audit/` once
  connector writes are durable.
- Use `@repo/storage` for byte/object lifecycle when materializing fetched
  artifacts.
- Use `@repo/documents` for connector-backed document versions and parsing.
- Use package-local builders, factories, and memory repositories for tests.
- Add provider fakes through the public `./testing` surface when other packages
  or journeys need deterministic connector behavior.

## Do Not

- Do not add empty capability folders.
- Do not store raw OAuth access tokens, refresh tokens, API keys, cookies, or
  provider secrets in connector records.
- Do not import framework route, CLI, or app runtime code into this package.
- Do not make provider adapters import or mutate documents or evidence.
- Do not put product-specific SEC-1, proposal, close, accounting, or review
  semantics in this package.
- Do not use browser automation as part of the core connector loop.
- Do not make required audit behavior best-effort.
- Do not put transaction runner code in repository modules.
- Do not hold database transactions open across provider SDK calls, OAuth
  flows, storage bytes, document parsing, evidence writes, queues, workflows,
  email, Stripe, or AI.
- Do not add live Google Drive tests to the default test path.

## First Slice

The first real slice should model organization-scoped connections, external
resources, sync jobs, sync cursors, and fetched artifacts. It should prove the
mock-provider lifecycle before any Google Drive SDK code lands.

Target loop:

```txt
mock external file
  -> connector external resource
  -> fetched external artifact
  -> storage object
  -> connector document version
```

Evidence citation creation belongs in product code or journeys that compose
`@repo/evidence`; it should not be automatic provider behavior.
