import { createAuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"
import type { ApiActorContext } from "@repo/auth"
import { createEvidenceService } from "@repo/evidence"
import {
  buildEvidenceCitationSourceRecord,
  createMemoryEvidenceRepository,
  evidenceTestDate,
} from "@repo/evidence/testing"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createEvidenceApiService } from "./service.js"

const validActor = {
  actorType: "api_key",
  apiKeyId: "key_123",
  configId: "org_test",
  environment: "test",
  organizationId: "org_123",
  permissions: {
    evidence_citation: ["create", "read"],
    evidence_claim: ["create", "read", "update"],
    organization: ["read", "write"],
  },
} satisfies ApiActorContext

describe("createEvidenceApiService", () => {
  it.effect("exposes the minimal evidence claim and citation path", () =>
    Effect.gen(function* () {
      const repository = createMemoryEvidenceRepository({
        sources: [
          buildEvidenceCitationSourceRecord({
            documentChunkId: "docchunk_1",
            documentId: "doc_1",
            documentSourceSpanId: "docspan_1",
            documentVersionId: "docver_1",
            organizationId: "org_123",
          }),
        ],
        workspaceLinks: [{ id: "workspace_123", organizationId: "org_123" }],
      })
      const auditRepository = createMemoryAuditEventRepository()
      const audit = createAuditService({
        createId: createIdSequence(["audit_1", "audit_2", "audit_3"]),
        getRepository: () => auditRepository,
        now: () => evidenceTestDate,
      })
      const evidence = createEvidenceService({
        audit,
        createCitationId: () => "ecite_1",
        createClaimId: () => "eclaim_1",
        getRepository: () => repository,
        now: () => evidenceTestDate,
        persistenceMode: "direct",
      })
      const service = createEvidenceApiService({
        evidence,
      })
      const claim = yield* service.createClaimEffect(validActor, {
        claimKey: "answer.1",
        claimText: "Vendor encrypts customer data at rest.",
        organizationId: "org_123",
        sourceResource: {
          id: "answer_1",
          type: "sec1_answer",
        },
        workspaceId: "workspace_123",
      })
      const citation = yield* service.attachCitationEffect(validActor, {
        evidenceClaimId: claim.id,
        values: {
          organizationId: "org_123",
          quoteHash: "sha256:quote",
          quoteText: "Customer data is encrypted at rest.",
          relation: "supports",
          source: {
            documentChunkId: "docchunk_1",
            documentId: "doc_1",
            documentSourceSpanId: "docspan_1",
            documentVersionId: "docver_1",
          },
        },
      })
      const updated = yield* service.updateSupportStatusEffect(validActor, {
        evidenceClaimId: claim.id,
        values: {
          confidenceScore: 95,
          organizationId: "org_123",
          supportStatus: "supported",
        },
      })
      const claims = yield* service.listClaimsEffect(validActor, {
        organizationId: "org_123",
      })
      const citations = yield* service.listCitationsEffect(validActor, {
        evidenceClaimId: claim.id,
        query: {
          organizationId: "org_123",
        },
      })
      const bundle = yield* service.getClaimBundleEffect(validActor, {
        evidenceClaimId: claim.id,
        query: {
          organizationId: "org_123",
        },
      })
      const events = yield* audit.listAuditEventsEffect({
        limit: 10,
        organizationId: "org_123",
      })

      assert.strictEqual(claim.id, "eclaim_1")
      assert.deepStrictEqual(claim.sourceResource, {
        id: "answer_1",
        type: "sec1_answer",
      })
      assert.strictEqual(citation.id, "ecite_1")
      assert.deepStrictEqual(citation.source, {
        documentChunkId: "docchunk_1",
        documentId: "doc_1",
        documentSourceSpanId: "docspan_1",
        documentVersionId: "docver_1",
      })
      assert.strictEqual(updated.supportStatus, "supported")
      assert.strictEqual(updated.confidenceScore, 95)
      assert.deepStrictEqual(
        claims.claims.map((record) => record.id),
        ["eclaim_1"]
      )
      assert.deepStrictEqual(
        citations.citations.map((record) => record.id),
        ["ecite_1"]
      )
      assert.strictEqual(bundle.claim.id, "eclaim_1")
      assert.strictEqual(bundle.citationCount, 1)
      assert.deepStrictEqual(
        bundle.citations.map((record) => record.id),
        ["ecite_1"]
      )
      assert.deepStrictEqual(bundle.sourceResource, {
        id: "answer_1",
        type: "sec1_answer",
      })
      assert.strictEqual(bundle.supportStatus, "supported")
      assert.deepStrictEqual(events.map((event) => event.action).sort(), [
        "evidence.citation.attached",
        "evidence.claim.created",
        "evidence.claim.support_status.updated",
      ])
    })
  )

  it.effect("requires an organization-scoped API key", () =>
    Effect.gen(function* () {
      const service = createEvidenceApiService({
        evidence: createEvidenceService({
          getRepository: () => createMemoryEvidenceRepository(),
          persistenceMode: "direct",
        }),
      })
      const error = yield* Effect.flip(
        service.createClaimEffect(
          {
            ...validActor,
            organizationId: null,
          },
          {
            claimText: "Vendor encrypts customer data at rest.",
            organizationId: "org_123",
          }
        )
      )

      assert.strictEqual(error._tag, "EvidenceOrganizationForbiddenError")
    })
  )

  it.effect("denies organization-only API keys without evidence action permissions", () =>
    Effect.gen(function* () {
      const repository = createMemoryEvidenceRepository({
        workspaceLinks: [{ id: "workspace_123", organizationId: "org_123" }],
      })
      const evidence = createEvidenceService({
        audit: createAuditService({
          getRepository: () => createMemoryAuditEventRepository(),
          now: () => evidenceTestDate,
        }),
        createClaimId: () => "eclaim_1",
        getRepository: () => repository,
        now: () => evidenceTestDate,
        persistenceMode: "direct",
      })
      const service = createEvidenceApiService({
        evidence,
      })
      const organizationOnlyActor = {
        ...validActor,
        permissions: {
          organization: ["read", "write"],
        },
      } satisfies ApiActorContext
      const error = yield* Effect.flip(
        service.createClaimEffect(organizationOnlyActor, {
          claimText: "Vendor encrypts customer data at rest.",
          organizationId: "org_123",
          workspaceId: "workspace_123",
        })
      )
      const claims = yield* evidence.listClaimsEffect({
        authorization: {
          actor: {
            apiKeyId: "key_reader",
            configId: "org_test",
            environment: "test",
            organizationId: "org_123",
            type: "api_key",
          },
          permissionGrants: [{ permissions: ["read"], resource: "evidence_claim" }],
        },
        organizationId: "org_123",
      })

      assert.strictEqual(error._tag, "AccessDeniedError")
      assert.deepStrictEqual(claims, [])
    })
  )

  it.effect("requires citation read permission for claim bundles", () =>
    Effect.gen(function* () {
      const repository = createMemoryEvidenceRepository()
      const evidence = createEvidenceService({
        audit: createAuditService({
          getRepository: () => createMemoryAuditEventRepository(),
          now: () => evidenceTestDate,
        }),
        createClaimId: () => "eclaim_1",
        getRepository: () => repository,
        now: () => evidenceTestDate,
        persistenceMode: "direct",
      })
      const service = createEvidenceApiService({
        evidence,
      })
      const claim = yield* evidence.createClaimEffect({
        authorization: {
          actor: {
            apiKeyId: "key_writer",
            configId: "org_test",
            environment: "test",
            organizationId: "org_123",
            type: "api_key",
          },
          permissionGrants: [{ permissions: ["create"], resource: "evidence_claim" }],
        },
        claimText: "Vendor encrypts customer data at rest.",
        organizationId: "org_123",
      })
      const error = yield* Effect.flip(
        service.getClaimBundleEffect(
          {
            ...validActor,
            permissions: {
              evidence_claim: ["read"],
              organization: ["read"],
            },
          },
          {
            evidenceClaimId: claim.id,
            query: {
              organizationId: "org_123",
            },
          }
        )
      )

      assert.strictEqual(error._tag, "AccessDeniedError")
    })
  )
})

function createIdSequence(values: readonly string[]): () => string {
  const remaining = [...values]

  return () => {
    const value = remaining.shift()

    if (value === undefined || value.length === 0) {
      throw new Error("No ids remain in test id sequence.")
    }

    return value
  }
}
