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

## First Use: Provider-Free Direct Mode

```ts
import { assert, it } from "@effect/vitest"
import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import { createEvidenceService, evidenceAuditActions } from "@repo/evidence"
import {
  createEvidenceAuthorization,
  createMemoryEvidenceRepository,
} from "@repo/evidence/testing"
import { Effect } from "effect"

it.effect("creates evidence with stable memory persistence", () =>
  Effect.gen(function* () {
    const auditRepository = createMemoryAuditEventRepository()
    const audit = createAuditService({
      getRepository: () => auditRepository,
    })
    const repository = createMemoryEvidenceRepository()
    const service = createEvidenceService({
      audit,
      createClaimId: () => "eclaim_first_use",
      getRepository: () => repository,
      persistenceMode: "direct",
    })

    const claim = yield* service.createClaimEffect({
      authorization: createEvidenceAuthorization("org_first_use"),
      claimText: "Customer data is encrypted at rest.",
      organizationId: "org_first_use",
    })
    const persisted = yield* repository.getEvidenceClaimEffect({
      evidenceClaimId: claim.id,
      organizationId: "org_first_use",
    })
    const auditEvents = yield* audit.listAuditEventsEffect({
      organizationId: "org_first_use",
    })

    assert.strictEqual(persisted?.id, "eclaim_first_use")
    assert.deepStrictEqual(
      auditEvents.map((event) => event.action),
      [evidenceAuditActions.claimCreated]
    )
  })
)
```

The calling test owns Effect execution. Both owner repositories keep stable
identity in memory, explicit direct mode opens no transaction, and this claim
path does no AI or provider work. Do not construct a fresh Evidence or Audit
memory repository inside either `getRepository` resolver.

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
- `getClaimLinkTargetEffect` is the narrow owner reader for cross-package link
  validation. It returns only claim identity plus organization/workspace scope
  and hides claims outside the requested organization.
- On the default DB-backed path, claim creation, citation attachment, and
  support-status updates run in one short database transaction with their
  required audit event. If required audit cannot be recorded, the matching
  evidence row change rolls back.
- `persistenceMode: "database"` is also available when a caller wants to name
  the default owner-atomic behavior explicitly. Database mode does not accept
  repository, audit, or lifecycle-runner overrides.
- `persistenceMode: "direct"` is an explicit fail-loud/non-atomic composition
  for memory tests and deliberate adapters. A required audit failure still
  fails the service call, but an Evidence write completed before that failure
  may remain.
- `persistenceMode: "custom-transaction"` delegates atomicity to the supplied
  lifecycle runner. The caller must also supply an aligned root
  `getRepository` view because authorization and owner reads can occur before a
  lifecycle callback. The runner supplies transaction-scoped Evidence and
  Audit dependencies; the caller must test and document any atomicity claim.
- AI generation owner validation remains outside Evidence lifecycle callbacks.
  The Documents-owned citation-source projection remains inside citation
  callbacks through the transaction-scoped `EvidenceRepository`; lifecycle
  runners must not import Documents or AI services directly.

Direct and custom composition must return a stable logical store. Evidence can
resolve the root repository for authorization or owner validation and resolve
it again inside a direct lifecycle callback. Capture one repository and return
that instance:

```ts
const repository = createMemoryEvidenceRepository()
const service = createEvidenceService({
  audit,
  getRepository: () => repository,
  persistenceMode: "direct",
})
```

Do not use `getRepository: () => createMemoryEvidenceRepository()`: each
resolution creates a disconnected store, so validation, writes, and later
reads can observe different state. Custom-transaction composition has the same
stable-root requirement, and its root resolver must additionally reflect the
same logical store supplied by the lifecycle runner.

## Transaction Matrix

| Transition | Service Method | Persistence Mode | Guarantee | Lifecycle Callback Boundary |
|---|---|---|---|---|
| Create claim | `createClaimEffect` | `database` (default or explicit) | Owner-atomic `evidence_claim` and `audit_event`; both commit or roll back. | Access, workspace ownership, and AI generation owner validation happen before the callback. |
| Create claim | `createClaimEffect` | `direct` | Fail-loud/non-atomic; a claim written before required Audit fails may remain. | The same owner validation stays outside the callback. |
| Create claim | `createClaimEffect` | `custom-transaction` | Caller-owned atomicity through the supplied runner and aligned root repository. | The same owner validation stays outside the callback. |
| Attach citation | `attachCitationEffect` | `database` (default or explicit) | Owner-atomic `evidence_citation` and `audit_event`; both commit or roll back. | Access, claim, and AI generation owner validation happen before the callback. The Documents citation-source projection is read inside it through `EvidenceRepository`. |
| Attach citation | `attachCitationEffect` | `direct` | Fail-loud/non-atomic; a citation written before required Audit fails may remain. | The same outside/inside split is preserved without opening a transaction. |
| Attach citation | `attachCitationEffect` | `custom-transaction` | Caller-owned atomicity through the supplied runner and aligned root repository. | The same outside/inside split is preserved by the caller-owned runner. |
| Update support status | `updateClaimSupportStatusEffect` | `database` (default or explicit) | Owner-atomic `evidence_claim` and `audit_event`; both commit or roll back. | Evidence access, read, update, and required Audit occur inside one short callback. |
| Update support status | `updateClaimSupportStatusEffect` | `direct` | Fail-loud/non-atomic; an update written before required Audit fails may remain. | The callback runs directly without opening a transaction. |
| Update support status | `updateClaimSupportStatusEffect` | `custom-transaction` | Caller-owned atomicity through the supplied runner and aligned root repository. | The caller-owned runner defines the callback boundary. |
| Read claim bundle | `getClaimBundleEffect` | all | Read-only through the selected root repository. | No lifecycle callback. |
| Get/list claims and citations | `getClaimEffect`, `listClaimsEffect`, `listCitationsEffect` | all | Read-only through the selected root repository. | No lifecycle callback. |

## Verification

The package has unit, repository integration, service transaction integration,
vocabulary-drift, and import boundary tests. The transaction integration tests
prove evidence lifecycle writes commit with required audit and roll back when
audit recording fails. The cross-package runtime proof lives in
`packages/journeys/src/journeys/evidence.e2e.test.ts` and exercises documents,
evidence, audit, API auth, OpenAPI client typing, conflict responses, and the
claim bundle read model through the running API.
