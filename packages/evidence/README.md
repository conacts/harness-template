# @repo/evidence

Durable evidence behavior for the harness template.

Read `docs/harness/evidence.md` before changing this package.

## Scope

This package should own:

- evidence claim lifecycle behavior;
- citation records that point to documents, chunks, and source spans;
- support-status transitions for claims;
- package-specific typed errors and Effect-backed service behavior;
- package-owned repository queries;
- reusable test builders, factories, and memory repositories under
  `src/testing/`;
- package-local audit recorders under `src/audit/`.

This package should not own HTTP routes, CLI commands, app process wiring, or
product-specific answer/questionnaire behavior.

## Service Surface

Use `createEvidenceService` for package behavior. The initial durable service
exposes:

- `createClaimEffect`
- `getClaimEffect`
- `getClaimBundleEffect`
- `listClaimsEffect`
- `attachCitationEffect`
- `listCitationsEffect`
- `updateClaimSupportStatusEffect`

Keep expected failures in `src/errors.ts`, and prefer package-specific error
wrappers when downstream providers, audit, queues, or repositories fail.

## Lifecycle Rules

- Claims are organization-scoped and may be workspace-scoped.
- Citations must point at an existing document, version, chunk, and optional
  source span in the same organization.
- A claim cannot have duplicate citations for the same source and relation.
- Support-status updates must change either `supportStatus` or
  `confidenceScore`. Omitted confidence preserves the existing value; explicit
  `null` clears it.
- Claim bundles are read models for downstream exports, evals, and agents. They
  return the claim, citations, source-resource metadata, support status, and
  citation count without changing state.
- On the default DB-backed path, support-status updates run in one short
  database transaction with their required audit event. If
  `evidence.claim.support_status.updated` cannot be recorded, the support-status
  update rolls back.
- Custom repository or custom audit service wiring stays direct so tests and
  explicit adapters do not need to implement transaction machinery.

## Verification

The package has unit, repository integration, service transaction integration,
vocabulary-drift, and import boundary tests. The transaction integration test
proves support-status updates commit with required audit and roll back when
audit recording fails. The cross-package runtime proof lives in
`packages/journeys/src/journeys/evidence.e2e.test.ts` and exercises documents,
evidence, audit, API auth, OpenAPI client typing, conflict responses, and the
claim bundle read model through the running API.
