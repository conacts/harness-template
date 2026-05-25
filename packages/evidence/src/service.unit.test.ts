import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { AuditInputError, createAuditService, type AuditService } from "@repo/audit"
import { createMemoryAuditEventRepository } from "@repo/audit/testing"

import { evidenceAuditActions } from "./audit/index.js"
import {
  EvidenceAuditRecordError,
  EvidenceClaimUnchangedError,
  EvidenceCitationConflictError,
  EvidenceInputError,
  EvidenceNotFoundError,
} from "./errors.js"
import type { EvidenceRepository } from "./repository.js"
import { createEvidenceService, type EvidenceAccessAuthorizationInput } from "./service.js"
import {
  buildEvidenceClaimRecord,
  createEvidenceCitationSourceRecord,
  createMemoryEvidenceRepository,
  evidenceTestDate,
} from "./testing/index.js"

describe("createEvidenceService", () => {
  it.effect("returns a health result for the package", () =>
    Effect.gen(function* () {
      const service = createAuthorizedEvidenceService()
      const result = yield* service.checkHealthEffect()

      assert.deepStrictEqual(result, {
        ok: true,
        packageName: "@repo/evidence",
      })
    })
  )

  it.effect("creates and lists normalized claims with required audit", () =>
    Effect.gen(function* () {
      const audit = createTestAuditService()
      const repository = createMemoryEvidenceRepository({
        workspaceLinks: [{ id: "workspace_1", organizationId: "org_1" }],
      })
      const service = createAuthorizedEvidenceService({
        audit,
        createClaimId: createIdSequence([" eclaim_1 ", "eclaim_2"]),
        getRepository: () => repository,
        now: () => evidenceTestDate,
      })
      const claim = yield* service.createClaimEffect({
        claimKey: " answer.1 ",
        claimText: " Vendor encrypts customer data at rest. ",
        confidenceScore: 87,
        createdByUserId: " user_1 ",
        organizationId: " org_1 ",
        sourceResource: {
          id: " answer_1 ",
          type: " sec1_answer ",
        },
        workspaceId: " workspace_1 ",
      })
      yield* service.createClaimEffect({
        claimText: "Other tenant claim.",
        organizationId: "org_2",
      })
      const claims = yield* service.listClaimsEffect({
        organizationId: " org_1 ",
        sourceResource: {
          id: "answer_1",
          type: "sec1_answer",
        },
      })
      const auditEvents = yield* audit.listAuditEventsEffect({
        action: evidenceAuditActions.claimCreated,
        organizationId: "org_1",
      })

      assert.deepStrictEqual(claim, {
        aiGenerationId: null,
        claimKey: "answer.1",
        claimText: "Vendor encrypts customer data at rest.",
        confidenceScore: 87,
        createdAt: evidenceTestDate,
        createdByUserId: "user_1",
        id: "eclaim_1",
        organizationId: "org_1",
        sourceResourceId: "answer_1",
        sourceResourceType: "sec1_answer",
        supportStatus: "unassessed",
        updatedAt: evidenceTestDate,
        workspaceId: "workspace_1",
      })
      assert.deepStrictEqual(
        claims.map((record) => record.id),
        ["eclaim_1"]
      )
      assert.strictEqual(auditEvents[0]?.resourceId, "eclaim_1")
    })
  )

  it.effect("attaches citations to an existing claim and citeable document source", () =>
    Effect.gen(function* () {
      const audit = createTestAuditService()
      const repository = createMemoryEvidenceRepository({
        sources: [
          createEvidenceCitationSourceRecord({
            documentChunkId: "docchunk_1",
            documentId: "doc_1",
            documentSourceSpanId: "docspan_1",
            documentVersionId: "docver_1",
            organizationId: "org_1",
          }),
        ],
        workspaceLinks: [{ id: "workspace_1", organizationId: "org_1" }],
      })
      const service = createAuthorizedEvidenceService({
        audit,
        createCitationId: () => "ecite_1",
        createClaimId: () => "eclaim_1",
        getRepository: () => repository,
        now: () => evidenceTestDate,
      })
      const claim = yield* service.createClaimEffect({
        claimText: "Vendor encrypts customer data at rest.",
        organizationId: "org_1",
        workspaceId: "workspace_1",
      })
      const citation = yield* service.attachCitationEffect({
        documentChunkId: " docchunk_1 ",
        documentId: " doc_1 ",
        documentSourceSpanId: " docspan_1 ",
        documentVersionId: " docver_1 ",
        evidenceClaimId: claim.id,
        organizationId: "org_1",
        quoteHash: "sha256:quote",
        quoteText: " All customer data is encrypted at rest. ",
        relation: "supports",
      })
      const citations = yield* service.listCitationsEffect({
        evidenceClaimId: claim.id,
        organizationId: "org_1",
      })
      const auditEvents = yield* audit.listAuditEventsEffect({
        action: evidenceAuditActions.citationAttached,
        organizationId: "org_1",
      })

      assert.deepStrictEqual(citation, {
        aiGenerationId: null,
        createdAt: evidenceTestDate,
        documentChunkId: "docchunk_1",
        documentId: "doc_1",
        documentSourceSpanId: "docspan_1",
        documentVersionId: "docver_1",
        evidenceClaimId: "eclaim_1",
        id: "ecite_1",
        organizationId: "org_1",
        quoteHash: "sha256:quote",
        quoteText: "All customer data is encrypted at rest.",
        relation: "supports",
        workspaceId: "workspace_1",
      })
      assert.deepStrictEqual(
        citations.map((record) => record.id),
        ["ecite_1"]
      )
      assert.strictEqual(auditEvents[0]?.resourceId, "ecite_1")
    })
  )

  it.effect("rejects duplicate citations for the same claim source and relation", () =>
    Effect.gen(function* () {
      const repository = createMemoryEvidenceRepository({
        sources: [
          createEvidenceCitationSourceRecord({
            documentChunkId: "docchunk_1",
            documentId: "doc_1",
            documentSourceSpanId: null,
            documentVersionId: "docver_1",
            organizationId: "org_1",
          }),
        ],
      })
      const service = createAuthorizedEvidenceService({
        audit: createTestAuditService(),
        createCitationId: createIdSequence(["ecite_1", "ecite_2"]),
        createClaimId: () => "eclaim_1",
        getRepository: () => repository,
        now: () => evidenceTestDate,
      })
      const claim = yield* service.createClaimEffect({
        claimText: "Vendor encrypts customer data at rest.",
        organizationId: "org_1",
      })
      const citationInput = {
        documentChunkId: "docchunk_1",
        documentId: "doc_1",
        documentVersionId: "docver_1",
        evidenceClaimId: claim.id,
        organizationId: "org_1",
        relation: "supports" as const,
      }

      yield* service.attachCitationEffect(citationInput)
      const error = yield* Effect.flip(service.attachCitationEffect(citationInput))

      assert.strictEqual(error._tag, "EvidenceCitationConflictError")
      assert.ok(error instanceof EvidenceCitationConflictError)
      assert.strictEqual(error.evidenceClaimId, "eclaim_1")
      assert.strictEqual(error.documentChunkId, "docchunk_1")
      assert.strictEqual(error.documentSourceSpanId, null)
      assert.strictEqual(error.relation, "supports")
    })
  )

  it.effect("rejects linked workspaces and AI generations from another organization", () =>
    Effect.gen(function* () {
      const repository = createMemoryEvidenceRepository({
        aiGenerationLinks: [
          { id: "aigen_other", organizationId: "other_org" },
          { id: "aigen_org_1", organizationId: "org_1" },
        ],
        sources: [
          createEvidenceCitationSourceRecord({
            documentChunkId: "docchunk_1",
            documentId: "doc_1",
            documentSourceSpanId: null,
            documentVersionId: "docver_1",
            organizationId: "org_1",
          }),
        ],
        workspaceLinks: [{ id: "workspace_other", organizationId: "other_org" }],
      })
      const service = createAuthorizedEvidenceService({
        audit: createTestAuditService(),
        createClaimId: createIdSequence(["eclaim_1", "eclaim_2", "eclaim_3"]),
        getRepository: () => repository,
        now: () => evidenceTestDate,
      })
      const workspaceError = yield* Effect.flip(
        service.createClaimEffect({
          claimText: "Vendor encrypts customer data at rest.",
          organizationId: "org_1",
          workspaceId: "workspace_other",
        })
      )
      const aiGenerationError = yield* Effect.flip(
        service.createClaimEffect({
          aiGenerationId: "aigen_other",
          claimText: "Vendor encrypts customer data at rest.",
          organizationId: "org_1",
        })
      )
      const claim = yield* service.createClaimEffect({
        aiGenerationId: "aigen_org_1",
        claimText: "Vendor encrypts customer data at rest.",
        organizationId: "org_1",
      })
      const citationAiGenerationError = yield* Effect.flip(
        service.attachCitationEffect({
          aiGenerationId: "aigen_other",
          documentChunkId: "docchunk_1",
          documentId: "doc_1",
          documentVersionId: "docver_1",
          evidenceClaimId: claim.id,
          organizationId: "org_1",
          relation: "supports",
        })
      )

      assert.strictEqual(workspaceError._tag, "AccessDeniedError")
      assert.strictEqual(aiGenerationError._tag, "EvidenceInputError")
      assert.ok(aiGenerationError instanceof EvidenceInputError)
      assert.strictEqual(aiGenerationError.field, "aiGenerationId")
      assert.strictEqual(citationAiGenerationError._tag, "EvidenceInputError")
      assert.ok(citationAiGenerationError instanceof EvidenceInputError)
      assert.strictEqual(citationAiGenerationError.field, "aiGenerationId")
    })
  )

  it.effect("updates claim support status with required audit", () =>
    Effect.gen(function* () {
      const audit = createTestAuditService()
      const repository = createMemoryEvidenceRepository()
      const service = createAuthorizedEvidenceService({
        audit,
        createClaimId: () => "eclaim_1",
        getRepository: () => repository,
        now: () => evidenceTestDate,
      })
      const claim = yield* service.createClaimEffect({
        claimText: "Vendor encrypts customer data at rest.",
        organizationId: "org_1",
      })
      const updated = yield* service.updateClaimSupportStatusEffect({
        confidenceScore: 92,
        evidenceClaimId: claim.id,
        organizationId: "org_1",
        supportStatus: "supported",
      })
      const auditEvents = yield* audit.listAuditEventsEffect({
        action: evidenceAuditActions.supportStatusUpdated,
        organizationId: "org_1",
      })

      assert.strictEqual(updated.supportStatus, "supported")
      assert.strictEqual(updated.confidenceScore, 92)
      assert.strictEqual(auditEvents[0]?.resourceId, "eclaim_1")
      assert.deepStrictEqual(auditEvents[0]?.metadataJson, {
        nextConfidenceScore: 92,
        nextSupportStatus: "supported",
        previousConfidenceScore: null,
        previousSupportStatus: "unassessed",
        workspaceId: null,
      })
    })
  )

  it.effect("returns a claim bundle with sorted citations and source metadata", () =>
    Effect.gen(function* () {
      const repository = createMemoryEvidenceRepository({
        sources: [
          createEvidenceCitationSourceRecord({
            documentChunkId: "docchunk_1",
            documentId: "doc_1",
            documentSourceSpanId: "docspan_1",
            documentVersionId: "docver_1",
            organizationId: "org_1",
          }),
          createEvidenceCitationSourceRecord({
            documentChunkId: "docchunk_2",
            documentId: "doc_1",
            documentSourceSpanId: "docspan_2",
            documentVersionId: "docver_1",
            organizationId: "org_1",
          }),
        ],
      })
      const service = createAuthorizedEvidenceService({
        audit: createTestAuditService(),
        createCitationId: createIdSequence(["ecite_1", "ecite_2"]),
        createClaimId: () => "eclaim_1",
        getRepository: () => repository,
        now: () => evidenceTestDate,
      })
      const claim = yield* service.createClaimEffect({
        claimText: "Vendor encrypts customer data at rest.",
        organizationId: "org_1",
        sourceResource: {
          id: "answer_1",
          type: "sec1_answer",
        },
        supportStatus: "supported",
      })

      yield* service.attachCitationEffect({
        documentChunkId: "docchunk_1",
        documentId: "doc_1",
        documentSourceSpanId: "docspan_1",
        documentVersionId: "docver_1",
        evidenceClaimId: claim.id,
        organizationId: "org_1",
        relation: "supports",
      })
      yield* service.attachCitationEffect({
        documentChunkId: "docchunk_2",
        documentId: "doc_1",
        documentSourceSpanId: "docspan_2",
        documentVersionId: "docver_1",
        evidenceClaimId: claim.id,
        organizationId: "org_1",
        relation: "related",
      })

      const bundle = yield* service.getClaimBundleEffect({
        evidenceClaimId: claim.id,
        organizationId: "org_1",
      })

      assert.strictEqual(bundle.claim.id, "eclaim_1")
      assert.strictEqual(bundle.supportStatus, "supported")
      assert.deepStrictEqual(bundle.sourceResource, {
        id: "answer_1",
        type: "sec1_answer",
      })
      assert.strictEqual(bundle.citationCount, 2)
      assert.deepStrictEqual(
        bundle.citations.map((citation) => citation.id),
        ["ecite_1", "ecite_2"]
      )
      assert.deepStrictEqual(
        bundle.citations.map((citation) => ({
          documentChunkId: citation.documentChunkId,
          documentSourceSpanId: citation.documentSourceSpanId,
          quoteHash: citation.quoteHash,
          relation: citation.relation,
        })),
        [
          {
            documentChunkId: "docchunk_1",
            documentSourceSpanId: "docspan_1",
            quoteHash: null,
            relation: "supports",
          },
          {
            documentChunkId: "docchunk_2",
            documentSourceSpanId: "docspan_2",
            quoteHash: null,
            relation: "related",
          },
        ]
      )
    })
  )

  it.effect("preserves confidence score when support status changes without confidence input", () =>
    Effect.gen(function* () {
      const audit = createTestAuditService()
      const repository = createMemoryEvidenceRepository()
      const service = createAuthorizedEvidenceService({
        audit,
        createClaimId: () => "eclaim_1",
        getRepository: () => repository,
        now: () => evidenceTestDate,
      })
      const claim = yield* service.createClaimEffect({
        claimText: "Vendor encrypts customer data at rest.",
        confidenceScore: 88,
        organizationId: "org_1",
      })
      const updated = yield* service.updateClaimSupportStatusEffect({
        evidenceClaimId: claim.id,
        organizationId: "org_1",
        supportStatus: "supported",
      })
      const auditEvents = yield* audit.listAuditEventsEffect({
        action: evidenceAuditActions.supportStatusUpdated,
        organizationId: "org_1",
      })

      assert.strictEqual(updated.supportStatus, "supported")
      assert.strictEqual(updated.confidenceScore, 88)
      assert.deepStrictEqual(auditEvents[0]?.metadataJson, {
        nextConfidenceScore: 88,
        nextSupportStatus: "supported",
        previousConfidenceScore: 88,
        previousSupportStatus: "unassessed",
        workspaceId: null,
      })
    })
  )

  it.effect("allows confidence-only updates and explicit confidence clearing", () =>
    Effect.gen(function* () {
      const audit = createTestAuditService()
      const repository = createMemoryEvidenceRepository()
      const service = createAuthorizedEvidenceService({
        audit,
        createClaimId: () => "eclaim_1",
        getRepository: () => repository,
        now: () => evidenceTestDate,
      })
      const claim = yield* service.createClaimEffect({
        claimText: "Vendor encrypts customer data at rest.",
        confidenceScore: 88,
        organizationId: "org_1",
      })
      const rescored = yield* service.updateClaimSupportStatusEffect({
        confidenceScore: 91,
        evidenceClaimId: claim.id,
        organizationId: "org_1",
        supportStatus: "unassessed",
      })
      const cleared = yield* service.updateClaimSupportStatusEffect({
        confidenceScore: null,
        evidenceClaimId: claim.id,
        organizationId: "org_1",
        supportStatus: "unassessed",
      })
      const auditEvents = yield* audit.listAuditEventsEffect({
        action: evidenceAuditActions.supportStatusUpdated,
        organizationId: "org_1",
      })

      assert.strictEqual(rescored.supportStatus, "unassessed")
      assert.strictEqual(rescored.confidenceScore, 91)
      assert.strictEqual(cleared.confidenceScore, null)
      assert.strictEqual(auditEvents.length, 2)
      assert.deepStrictEqual(auditEvents[0]?.metadataJson, {
        nextConfidenceScore: 91,
        nextSupportStatus: "unassessed",
        previousConfidenceScore: 88,
        previousSupportStatus: "unassessed",
        workspaceId: null,
      })
      assert.deepStrictEqual(auditEvents[1]?.metadataJson, {
        nextConfidenceScore: null,
        nextSupportStatus: "unassessed",
        previousConfidenceScore: 91,
        previousSupportStatus: "unassessed",
        workspaceId: null,
      })
    })
  )

  it.effect("rejects support updates that do not change status or confidence", () =>
    Effect.gen(function* () {
      const audit = createTestAuditService()
      const repository = createMemoryEvidenceRepository()
      const service = createAuthorizedEvidenceService({
        audit,
        createClaimId: () => "eclaim_1",
        getRepository: () => repository,
        now: () => evidenceTestDate,
      })
      const claim = yield* service.createClaimEffect({
        claimText: "Vendor encrypts customer data at rest.",
        confidenceScore: 88,
        organizationId: "org_1",
      })
      const omittedConfidenceError = yield* Effect.flip(
        service.updateClaimSupportStatusEffect({
          evidenceClaimId: claim.id,
          organizationId: "org_1",
          supportStatus: "unassessed",
        })
      )
      const sameConfidenceError = yield* Effect.flip(
        service.updateClaimSupportStatusEffect({
          confidenceScore: 88,
          evidenceClaimId: claim.id,
          organizationId: "org_1",
          supportStatus: "unassessed",
        })
      )
      const auditEvents = yield* audit.listAuditEventsEffect({
        action: evidenceAuditActions.supportStatusUpdated,
        organizationId: "org_1",
      })

      assert.strictEqual(omittedConfidenceError._tag, "EvidenceClaimUnchangedError")
      assert.ok(omittedConfidenceError instanceof EvidenceClaimUnchangedError)
      assert.strictEqual(sameConfidenceError._tag, "EvidenceClaimUnchangedError")
      assert.ok(sameConfidenceError instanceof EvidenceClaimUnchangedError)
      assert.deepStrictEqual(auditEvents, [])
    })
  )

  it.effect("rejects citations when the source is missing or cross-tenant", () =>
    Effect.gen(function* () {
      const repository = createMemoryEvidenceRepository({
        sources: [
          createEvidenceCitationSourceRecord({
            documentChunkId: "docchunk_1",
            documentId: "doc_1",
            documentSourceSpanId: null,
            documentVersionId: "docver_1",
            organizationId: "other_org",
          }),
        ],
      })
      const service = createAuthorizedEvidenceService({
        audit: createTestAuditService(),
        createClaimId: () => "eclaim_1",
        getRepository: () => repository,
        now: () => evidenceTestDate,
      })
      const claim = yield* service.createClaimEffect({
        claimText: "Vendor encrypts customer data at rest.",
        organizationId: "org_1",
      })
      const error = yield* Effect.flip(
        service.attachCitationEffect({
          documentChunkId: "docchunk_1",
          documentId: "doc_1",
          documentVersionId: "docver_1",
          evidenceClaimId: claim.id,
          organizationId: "org_1",
          relation: "supports",
        })
      )

      assert.strictEqual(error._tag, "EvidenceNotFoundError")
      assert.ok(error instanceof EvidenceNotFoundError)
    })
  )

  it.effect("rejects malformed support and citation inputs before persistence", () =>
    Effect.gen(function* () {
      const repository = createMemoryEvidenceRepository()
      const service = createAuthorizedEvidenceService({
        audit: createTestAuditService(),
        getRepository: () => repository,
      })
      const invalidClaimError = yield* Effect.flip(
        service.createClaimEffect({
          claimText: " ",
          organizationId: "org_1",
        })
      )
      const claim = yield* service.createClaimEffect({
        claimText: "Valid claim.",
        organizationId: "org_1",
      })
      const invalidCitationError = yield* Effect.flip(
        service.attachCitationEffect({
          documentChunkId: "docchunk_1",
          documentId: "doc_1",
          documentVersionId: "docver_1",
          evidenceClaimId: claim.id,
          organizationId: "org_1",
          quoteText: "Quote without hash.",
          relation: "supports",
        })
      )

      assert.strictEqual(invalidClaimError._tag, "EvidenceInputError")
      assert.ok(invalidClaimError instanceof EvidenceInputError)
      assert.strictEqual(invalidCitationError._tag, "EvidenceInputError")
      assert.ok(invalidCitationError instanceof EvidenceInputError)
    })
  )

  it.effect("requires evidence action permissions before reads and lifecycle writes", () =>
    Effect.gen(function* () {
      const audit = createTestAuditService()
      const repository = createMemoryEvidenceRepository({
        sources: [
          createEvidenceCitationSourceRecord({
            documentChunkId: "docchunk_1",
            documentId: "doc_1",
            documentSourceSpanId: null,
            documentVersionId: "docver_1",
            organizationId: "org_1",
          }),
        ],
      })
      const service = createEvidenceService({
        audit,
        createCitationId: () => "ecite_1",
        createClaimId: () => "eclaim_1",
        getRepository: () => repository,
        now: () => evidenceTestDate,
      })
      const organizationOnlyAuthorization = createEvidenceAuthorization("org_1", [
        { permissions: ["read", "write"], resource: "organization" },
      ])
      const deniedCreate = yield* Effect.flip(
        service.createClaimEffect({
          authorization: organizationOnlyAuthorization,
          claimText: "Vendor encrypts customer data at rest.",
          organizationId: "org_1",
        })
      )
      const claim = yield* service.createClaimEffect({
        authorization: createEvidenceAuthorization("org_1"),
        claimText: "Vendor encrypts customer data at rest.",
        organizationId: "org_1",
      })
      const deniedList = yield* Effect.flip(
        service.listClaimsEffect({
          authorization: organizationOnlyAuthorization,
          organizationId: "org_1",
        })
      )
      const deniedGet = yield* Effect.flip(
        service.getClaimEffect({
          authorization: organizationOnlyAuthorization,
          evidenceClaimId: claim.id,
          organizationId: "org_1",
        })
      )
      const deniedBundle = yield* Effect.flip(
        service.getClaimBundleEffect({
          authorization: organizationOnlyAuthorization,
          evidenceClaimId: claim.id,
          organizationId: "org_1",
        })
      )
      const deniedBundleWithoutCitationRead = yield* Effect.flip(
        service.getClaimBundleEffect({
          authorization: createEvidenceAuthorization("org_1", [
            { permissions: ["read"], resource: "evidence_claim" },
          ]),
          evidenceClaimId: claim.id,
          organizationId: "org_1",
        })
      )
      const deniedCitation = yield* Effect.flip(
        service.attachCitationEffect({
          authorization: organizationOnlyAuthorization,
          documentChunkId: "docchunk_1",
          documentId: "doc_1",
          documentVersionId: "docver_1",
          evidenceClaimId: claim.id,
          organizationId: "org_1",
          relation: "supports",
        })
      )
      const deniedCitationList = yield* Effect.flip(
        service.listCitationsEffect({
          authorization: organizationOnlyAuthorization,
          evidenceClaimId: claim.id,
          organizationId: "org_1",
        })
      )
      const deniedSupportUpdate = yield* Effect.flip(
        service.updateClaimSupportStatusEffect({
          authorization: organizationOnlyAuthorization,
          evidenceClaimId: claim.id,
          organizationId: "org_1",
          supportStatus: "supported",
        })
      )
      const auditEvents = yield* audit.listAuditEventsEffect({
        limit: 10,
        organizationId: "org_1",
      })

      for (const error of [
        deniedCreate,
        deniedList,
        deniedGet,
        deniedBundle,
        deniedBundleWithoutCitationRead,
        deniedCitation,
        deniedCitationList,
        deniedSupportUpdate,
      ]) {
        assert.strictEqual(error._tag, "AccessDeniedError")
      }
      assert.deepStrictEqual(
        auditEvents.map((event) => event.action),
        [evidenceAuditActions.claimCreated]
      )
    })
  )

  it.effect("denies claim-by-id operations before loading claim records", () =>
    Effect.gen(function* () {
      const baseRepository = createMemoryEvidenceRepository({
        claims: [
          {
            aiGenerationId: null,
            claimKey: null,
            claimText: "Vendor encrypts customer data at rest.",
            confidenceScore: null,
            createdAt: evidenceTestDate,
            createdByUserId: null,
            id: "eclaim_1",
            organizationId: "org_1",
            sourceResourceId: null,
            sourceResourceType: null,
            supportStatus: "unassessed",
            updatedAt: evidenceTestDate,
            workspaceId: null,
          },
        ],
      })
      let claimReads = 0
      const repository: EvidenceRepository = {
        ...baseRepository,
        getEvidenceClaimEffect: (input) =>
          Effect.gen(function* () {
            claimReads += 1

            return yield* baseRepository.getEvidenceClaimEffect(input)
          }),
      }
      const service = createEvidenceService({
        audit: createTestAuditService(),
        getRepository: () => repository,
      })
      const authorization = createEvidenceAuthorization("org_1", [
        { permissions: ["read"], resource: "organization" },
      ])

      const deniedGet = yield* Effect.flip(
        service.getClaimEffect({
          authorization,
          evidenceClaimId: "eclaim_1",
          organizationId: "org_1",
        })
      )
      const deniedBundle = yield* Effect.flip(
        service.getClaimBundleEffect({
          authorization,
          evidenceClaimId: "eclaim_1",
          organizationId: "org_1",
        })
      )
      const deniedCitation = yield* Effect.flip(
        service.attachCitationEffect({
          authorization,
          documentChunkId: "docchunk_1",
          documentId: "doc_1",
          documentVersionId: "docver_1",
          evidenceClaimId: "eclaim_1",
          organizationId: "org_1",
          relation: "supports",
        })
      )
      const deniedCitationList = yield* Effect.flip(
        service.listCitationsEffect({
          authorization,
          evidenceClaimId: "eclaim_1",
          organizationId: "org_1",
        })
      )
      const deniedSupportUpdate = yield* Effect.flip(
        service.updateClaimSupportStatusEffect({
          authorization,
          evidenceClaimId: "eclaim_1",
          organizationId: "org_1",
          supportStatus: "supported",
        })
      )

      for (const error of [
        deniedGet,
        deniedBundle,
        deniedCitation,
        deniedCitationList,
        deniedSupportUpdate,
      ]) {
        assert.strictEqual(error._tag, "AccessDeniedError")
      }
      assert.strictEqual(claimReads, 0)
    })
  )

  it.effect("constrains claim lists to the authorized workspace scope", () =>
    Effect.gen(function* () {
      const repository = createMemoryEvidenceRepository({
        claims: [
          buildEvidenceClaimRecord({
            id: "eclaim_workspace_1",
            organizationId: "org_1",
            workspaceId: "workspace_1",
          }),
          buildEvidenceClaimRecord({
            id: "eclaim_workspace_2",
            organizationId: "org_1",
            workspaceId: "workspace_2",
          }),
        ],
        workspaceLinks: [
          { id: "workspace_1", organizationId: "org_1" },
          { id: "workspace_2", organizationId: "org_1" },
        ],
      })
      const service = createEvidenceService({
        audit: createTestAuditService(),
        getRepository: () => repository,
      })
      const authorization = createEvidenceAuthorization("org_1")
      const claims = yield* service.listClaimsEffect({
        authorization: {
          ...authorization,
          actor: {
            ...authorization.actor,
            workspaceId: "workspace_1",
          },
        },
        organizationId: "org_1",
      })

      assert.deepStrictEqual(
        claims.map((claim) => claim.id),
        ["eclaim_workspace_1"]
      )
    })
  )

  it.effect("fails loudly when required audit recording fails", () =>
    Effect.gen(function* () {
      const service = createAuthorizedEvidenceService({
        audit: createFailingAuditService(),
        createClaimId: () => "eclaim_1",
        getRepository: () => createMemoryEvidenceRepository(),
        now: () => evidenceTestDate,
      })
      const error = yield* Effect.flip(
        service.createClaimEffect({
          claimText: "Vendor encrypts customer data at rest.",
          organizationId: "org_1",
        })
      )

      assert.strictEqual(error._tag, "EvidenceAuditRecordError")
      assert.ok(error instanceof EvidenceAuditRecordError)
    })
  )
})

function createTestAuditService(): AuditService {
  const repository = createMemoryAuditEventRepository({ now: () => evidenceTestDate })

  return createAuditService({
    createId: createIdSequence(["audit_1", "audit_2", "audit_3", "audit_4", "audit_5"]),
    getRepository: () => repository,
    now: () => evidenceTestDate,
  })
}

function createFailingAuditService(): AuditService {
  return {
    checkHealthEffect: () =>
      Effect.succeed({
        ok: true,
        packageName: "@repo/audit",
      }),
    getResourceTimelineEffect: () =>
      Effect.fail(
        new AuditInputError({
          field: "test",
          message: "Audit failed.",
        })
      ),
    listAuditEventsEffect: () =>
      Effect.fail(
        new AuditInputError({
          field: "test",
          message: "Audit failed.",
        })
      ),
    recordAuditEventEffect: () =>
      Effect.fail(
        new AuditInputError({
          field: "test",
          message: "Audit failed.",
        })
      ),
  }
}

function createAuthorizedEvidenceService(...args: Parameters<typeof createEvidenceService>) {
  const service = createEvidenceService(...args)

  return {
    ...service,
    attachCitationEffect: (
      input: Omit<Parameters<typeof service.attachCitationEffect>[0], "authorization">
    ) =>
      service.attachCitationEffect({
        ...input,
        authorization: createEvidenceAuthorization(input.organizationId),
      }),
    createClaimEffect: (
      input: Omit<Parameters<typeof service.createClaimEffect>[0], "authorization">
    ) =>
      service.createClaimEffect({
        ...input,
        authorization: createEvidenceAuthorization(input.organizationId),
      }),
    getClaimBundleEffect: (
      input: Omit<Parameters<typeof service.getClaimBundleEffect>[0], "authorization">
    ) =>
      service.getClaimBundleEffect({
        ...input,
        authorization: createEvidenceAuthorization(input.organizationId),
      }),
    getClaimEffect: (input: Omit<Parameters<typeof service.getClaimEffect>[0], "authorization">) =>
      service.getClaimEffect({
        ...input,
        authorization: createEvidenceAuthorization(input.organizationId),
      }),
    listCitationsEffect: (
      input: Omit<Parameters<typeof service.listCitationsEffect>[0], "authorization">
    ) =>
      service.listCitationsEffect({
        ...input,
        authorization: createEvidenceAuthorization(input.organizationId),
      }),
    listClaimsEffect: (
      input: Omit<Parameters<typeof service.listClaimsEffect>[0], "authorization">
    ) =>
      service.listClaimsEffect({
        ...input,
        authorization: createEvidenceAuthorization(input.organizationId),
      }),
    updateClaimSupportStatusEffect: (
      input: Omit<Parameters<typeof service.updateClaimSupportStatusEffect>[0], "authorization">
    ) =>
      service.updateClaimSupportStatusEffect({
        ...input,
        authorization: createEvidenceAuthorization(input.organizationId),
      }),
  }
}

function createEvidenceAuthorization(
  organizationId: string,
  permissionGrants: EvidenceAccessAuthorizationInput["permissionGrants"] = [
    { permissions: ["create", "read", "update"], resource: "evidence_claim" },
    { permissions: ["create", "read"], resource: "evidence_citation" },
  ]
): EvidenceAccessAuthorizationInput {
  return {
    actor: {
      apiKeyId: `key_${organizationId.trim()}`,
      configId: "org_test",
      environment: "test",
      organizationId: organizationId.trim(),
      type: "api_key",
    },
    permissionGrants,
  }
}

function createIdSequence(values: readonly string[]): () => string {
  let index = 0

  return () => {
    const value = values[index]
    index += 1

    if (!value) {
      throw new Error("Test id sequence exhausted.")
    }

    return value
  }
}
