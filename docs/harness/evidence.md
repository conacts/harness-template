# Evidence Standard

`packages/evidence` owns durable support records for product outputs. It links
claims to cited source material and tracks whether a claim is supported,
unsupported, contradicted, or still unassessed.

Evidence is the bridge between parsed artifacts and reviewable product output.
It should make statements inspectable without taking over document parsing, AI
execution, eval scoring, or product-specific answer logic.

## Package Boundary

`packages/evidence` owns:

- evidence claim lifecycle behavior;
- citation records that point to document chunks and source spans;
- support-status transitions for claims;
- evidence-specific typed errors;
- evidence repository queries;
- package-local audit action names and recorders;
- package-local test builders, factories, and memory repositories.

It does not own:

- document parsing or chunk creation;
- raw document storage;
- AI prompt execution;
- product-specific questionnaires, proposals, or answers;
- final export formats;
- eval scoring rules.

Product packages should decide which statements need evidence. The evidence
package should persist the claim, attach source links, and expose enough
metadata for reviewers, evals, exports, and agents to inspect the support.

## Vocabulary

Use this language consistently:

- `claim`: a statement or product output that needs support.
- `citation`: a durable link from a claim to source material.
- `source`: the cited document, version, chunk, and optional source span.
- `supportStatus`: the current assessment of a claim.
- `relation`: how a citation relates to a claim.

The initial support statuses should stay boring:

- `unassessed`: no support decision has been made.
- `supported`: cited sources support the claim.
- `partially_supported`: sources support part of the claim.
- `unsupported`: no cited source supports the claim.
- `contradicted`: cited sources conflict with the claim.

The initial citation relations should be:

- `supports`
- `contradicts`
- `related`

Avoid product-specific labels such as `answered`, `compliant`, `exception`, or
`remediation_required` in this package. Those belong in product packages that
compose evidence.

## Data Model

The first durable model should be two core tables:

- `evidence_claim`
- `evidence_citation`

`evidence_claim` should be organization-scoped and may be workspace-scoped. It
should store:

- id;
- organization id;
- optional workspace id;
- optional created-by user id;
- optional source resource type and id for the product object that produced the
  claim;
- optional AI generation id when the claim came from model output;
- stable claim key when the product has one;
- claim text;
- support status;
- confidence score when supplied by a product or evaluator;
- timestamps.

`evidence_citation` should be organization-scoped and should reference one
claim. It should store:

- id;
- claim id;
- organization id;
- optional workspace id;
- document id;
- document version id;
- document chunk id;
- optional document source span id;
- relation;
- optional quote text or redacted snippet;
- quote hash;
- optional AI generation id when the citation was model-suggested;
- timestamps.

The service must validate tenant consistency across claim, document, chunk,
source-span, and AI-generation references. Database-level composite constraints
can follow once the first repository shape proves stable, but service writes
must already reject cross-organization links.

Caller-supplied document citation keys are owner-verified through the
Documents-owned transaction-capable reader exported from
`@repo/documents/citation-source`. The default Evidence repository supplies its
current query executor to that reader and receives only
organization/document/version/chunk/optional-span keys. Evidence does not
import the Documents root barrel or query Documents-owned chunk/source-span
tables, and it never loads document content, hashes, token counts, parse-run
data, offsets, page metadata, span kinds, or document lifecycle state for
citation validation.

Caller-supplied `aiGenerationId` values are owner-verified through an injected
AI generation reader before claim or citation rows and their required audit
events are written. Claim creation passes the normalized claim organization and
workspace. Citation attachment passes the persisted claim organization and
workspace, never a caller-selected citation workspace. The optional workspace
must match exactly: organization-only generations link only to
organization-only Evidence records, and workspace-scoped generations link only
inside the same workspace. The default Evidence HTTP composition wires the
AI-owned reader; `packages/evidence` owns only the structural port and never
imports the AI repository or table.

## Flow

```mermaid
flowchart TD
  documentParse["documents parse version"] --> chunks["document chunks and source spans"]
  aiGeneration["ai generation"] --> productOutput["product output"]
  productOutput --> createClaim["evidence creates claim"]
  chunks --> attachCitation["evidence attaches citation"]
  createClaim --> supportStatus["evidence updates support status"]
  attachCitation --> supportStatus
  createClaim --> auditClaim["audit: evidence.claim.created"]
  attachCitation --> auditCitation["audit: evidence.citation.attached"]
  supportStatus --> auditStatus["audit: evidence.claim.support_status.updated"]
  supportStatus --> evals["evals inspect support"]
  supportStatus --> exports["exports include citations"]
```

## Service Lifecycle

The first service surface should be small:

- `createClaimEffect`
- `getClaimEffect`
- `getClaimBundleEffect`
- `listClaimsEffect`
- `attachCitationEffect`
- `listCitationsEffect`
- `updateClaimSupportStatusEffect`

Repository calls are implementation details. API routes, workflows, journeys,
and product packages should call the evidence service unless they are testing
repository behavior directly.

Custom Evidence service composition that accepts non-null `aiGenerationId`
values must provide the structural generation-reader port. The port fails
closed when absent. This keeps memory tests and non-AI Evidence reads lightweight
without restoring a consumer-owned AI query.

Claim bundles are the first read model for downstream packages. They return the
claim, all citations for that claim, the source-resource pointer, support
status, and citation count. Bundles are read-only and should not emit audit
events.

Citation writes are idempotency-sensitive. A claim cannot have two citations
with the same document chunk, optional source span, and relation. Duplicate
attempts should fail with `EvidenceCitationConflictError` and map to
`EVIDENCE_CITATION_CONFLICT` over HTTP.

Support-status updates must be meaningful. Changing `supportStatus`, changing
`confidenceScore`, or explicitly clearing `confidenceScore` is valid. Repeating
the same support status while omitting confidence, or repeating the same
confidence score, should fail with `EvidenceClaimUnchangedError` and map to
`EVIDENCE_CLAIM_UNCHANGED` over HTTP.

## Audit Integration

Product-visible evidence lifecycle transitions should emit audit events:

- `evidence.claim.created`
- `evidence.citation.attached`
- `evidence.claim.support_status.updated`

Audit writes are required. Do not convert required audit writes into
best-effort logging.

Evidence is transaction-aware for every required product-visible lifecycle
event. On the default DB-backed path:

- `createClaimEffect` creates the claim and records `evidence.claim.created` in
  one short database transaction.
- `attachCitationEffect` verifies the claim/source, creates the citation, and
  records `evidence.citation.attached` in one short database transaction.
- `updateClaimSupportStatusEffect` reads the claim, updates support status, and
  records `evidence.claim.support_status.updated` in one short database
  transaction.

If the required audit insert fails, the evidence row change rolls back.
The Documents citation-source reader uses the same transaction executor for the
relationship check, so a missing, foreign, wrong-document, wrong-version,
wrong-chunk, or wrong-span source fails before both the citation and audit
write while Documents retains ownership of the projection semantics.

That reference is intentionally narrow:

- explicit direct composition keeps memory tests and deliberate adapters
  simple while naming its fail-loud/non-atomic semantics;
- explicit custom-transaction composition uses the caller's lifecycle runner
  and aligned root repository view;
- no provider calls, queue publishing, workflow starts, or other remote work
  happen inside the transaction;
- DB-backed integration tests prove commit and audit-failure rollback for
  claim creation, citation attachment, and support-status updates.

Future evidence lifecycle transitions should use the transaction path only when
the evidence write and audit write are one inseparable state change.

Evidence names persistence semantics at service construction:

- the zero-option path and explicit `persistenceMode: "database"` path are
  owner-atomic. Evidence and required Audit repositories are constructed from
  the same database transaction executor;
- `persistenceMode: "direct"` is deliberate fail-loud/non-atomic composition.
  Required Audit failure still fails the Effect, but an Evidence write
  completed before that failure may remain; and
- `persistenceMode: "custom-transaction"` delegates atomicity to the caller's
  lifecycle runner. The caller must supply an aligned root `getRepository`
  view because authorization and owner reads can occur before the lifecycle
  callback. The runner supplies transaction-scoped Evidence and Audit
  dependencies, and the caller must test and document any atomicity claim.

Direct and custom composition must use a stable root repository resolver.
Evidence can resolve that repository before a mutation and resolve it again
inside a direct lifecycle callback. Capture one repository instance or another
stable logical-store adapter and return it from every `getRepository` call. Do
not construct a new memory repository per resolution: validation, writes, and
later reads would observe disconnected stores. In custom-transaction mode, the
stable root view must additionally reflect the same logical store supplied by
the lifecycle runner.

Repository or Audit overrides never infer direct mode. Database mode rejects
those overrides, and a custom runner requires the explicit
`custom-transaction` discriminator.

AI generation owner validation remains outside Evidence lifecycle callbacks.
For citation attachment, the Documents-owned citation-source projection stays
inside the callback through the transaction-scoped `EvidenceRepository`.
Evidence transaction runners must not import AI or Documents services
directly.

Audit metadata must not contain raw document chunks, raw prompts, raw model
responses, or secrets. Prefer ids, counts, statuses, relation names, hashes, and
small redacted labels.

## API Visibility

The first HTTP path is intentionally narrow and exposed through
`packages/api/src/modules/evidence` under `/evidence`:

- `POST /evidence/claims`
- `GET /evidence/claims`
- `GET /evidence/claims/{evidenceClaimId}`
- `GET /evidence/claims/{evidenceClaimId}/bundle`
- `POST /evidence/claims/{evidenceClaimId}/citations`
- `GET /evidence/claims/{evidenceClaimId}/citations`
- `PATCH /evidence/claims/{evidenceClaimId}/support-status`

The API adapter must stay organization-scoped, require API-key auth, serialize
package records into stable wire shapes, and keep cross-resource validation
inside the evidence service. Do not add product-specific answer generation,
export creation, or evidence evaluation to the evidence API module.

The route middleware is only the coarse transport gate. Evidence service calls
must also receive the caller's access authorization context and enforce the
action manifest permissions for `evidence_claim` and `evidence_citation` before
durable evidence reads, writes, or audit records.

## Testing Expectations

Evidence tests should cover:

- typed validation for claim text, support status, citation relation, and source
  references;
- service behavior using memory repositories;
- required audit writes and fail-loud audit behavior;
- DB-backed transaction guardrails for claim creation, citation attachment, and
  support-status commit/audit rollback;
- exact Documents citation-source allow plus missing, cross-organization,
  wrong-document, wrong-version, wrong-chunk, and wrong-span rejection before
  citation or audit writes;
- duplicate citation rejection and no-op support update rejection;
- repository integration tests for DB-backed persistence and constraints;
- vocabulary drift tests to keep package constants aligned with DB checks;
- import boundary tests so evidence does not pull app, API, AI, chat, agent,
  provider, or raw environment behavior into the package core;
- `packages/journeys/src/journeys/evidence.e2e.test.ts`, which proves the
  no-UI path: create a document, parse text into chunks/source spans, create an
  evidence claim, attach a citation, reject duplicate citations, update support
  status, reject no-op support updates, read the claim bundle, and verify audit
  events. The same journey submits a foreign-organization document/chunk/span
  tuple through an otherwise-authorized API caller and proves opaque rejection
  before citation or attach-audit writes.

## Implementation DX Notes

Evidence should remain the reference implementation for turning a generated
package shell into a durable package. The smooth path was:

1. create the package shell with `pnpm gen package`;
2. define package-local docs before writing schema;
3. add DB schema, cleanup support, migration, and repository integration tests;
4. implement service, repository, package-local audit, and memory tests;
5. expose only thin API routes over the package service;
6. regenerate OpenAPI;
7. add journey steps and one no-UI e2e flow.

The main generator gaps found during this work are documented in
`docs/harness/product-domain-generator.md`. Do not solve those gaps inside
`packages/evidence`; improve the generator contract so the next durable package
gets the same rails automatically.

## Non-Goals

Do not build these in the first evidence slice:

- AI support scoring;
- retrieval;
- claim extraction from documents;
- product-specific questionnaires or answer drafting;
- export rendering;
- human review queues;
- multi-claim graph reasoning.

Those are useful later, but evidence first needs to be a boring, durable ledger
for claims, citations, and support status.
