import { and, eq } from "drizzle-orm"
import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import {
  auditEvent,
  aiGeneration,
  document,
  documentChunk,
  documentParseRun,
  documentSourceSpan,
  documentVersion,
  evidenceCitation,
  evidenceClaim,
  organization,
} from "@repo/db/schema"
import {
  buildAiGeneration,
  buildOrganization,
  cleanupTestDatabaseResources,
} from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"

import { evidenceAuditActions } from "./audit/index.js"
import { EvidenceAuditRecordError, EvidenceNotFoundError } from "./errors.js"
import { createEvidenceService, type EvidenceAccessAuthorizationInput } from "./service.js"
import type { EvidenceAiGenerationReader } from "./service/types.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule

const createdOrganizationIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")

  await dbClient.pool.query("select 1")
})

afterEach(async () => {
  await cleanupTestDatabaseResources(dbClient.pool, {
    organizationIds: createdOrganizationIds,
  })

  createdOrganizationIds.length = 0
})

describe("evidence service transaction integration", () => {
  it("runs AI owner reads before default claim and citation transactions", async () => {
    const organizationRecord = await createTestOrganization("generation_reader_order")
    const citationSource = await createTestCitationSource(
      organizationRecord.id,
      "generation_reader_order"
    )
    const claimGenerationIds = Array.from(
      { length: 5 },
      (_, index) => `aigen_claim_order_${index}_${organizationRecord.id}`
    )
    const citationGenerationIds = Array.from(
      { length: 5 },
      (_, index) => `aigen_citation_order_${index}_${organizationRecord.id}`
    )

    await dbClient.db.insert(aiGeneration).values(
      [...claimGenerationIds, ...citationGenerationIds].map((id) =>
        buildAiGeneration({
          id,
          organizationId: organizationRecord.id,
          workspaceId: null,
        })
      )
    )

    const claimService = createAuthorizedEvidenceService({
      createClaimId: createIdSequence(
        claimGenerationIds.map((_, index) => `eclaim_generation_order_${index}`)
      ),
      generationReader: createRootPoolBarrierGenerationReader(claimGenerationIds.length),
    })
    const claims = await Effect.runPromise(
      Effect.all(
        claimGenerationIds.map((aiGenerationId, index) =>
          claimService.createClaimEffect({
            aiGenerationId,
            claimText: `Concurrent claim ${index}.`,
            organizationId: organizationRecord.id,
          })
        ),
        { concurrency: "unbounded" }
      )
    )

    const citationService = createAuthorizedEvidenceService({
      createCitationId: createIdSequence(
        citationGenerationIds.map((_, index) => `ecite_generation_order_${index}`)
      ),
      generationReader: createRootPoolBarrierGenerationReader(citationGenerationIds.length),
    })
    const citations = await Effect.runPromise(
      Effect.all(
        citationGenerationIds.map((aiGenerationId, index) => {
          const claim = claims[index]

          if (!claim) {
            throw new Error(`Expected a claim at generation index ${index}.`)
          }

          return citationService.attachCitationEffect({
            aiGenerationId,
            documentChunkId: citationSource.documentChunkId,
            documentId: citationSource.documentId,
            documentSourceSpanId: citationSource.documentSourceSpanId,
            documentVersionId: citationSource.documentVersionId,
            evidenceClaimId: claim.id,
            organizationId: organizationRecord.id,
            relation: "supports",
          })
        }),
        { concurrency: "unbounded" }
      )
    )

    expect(claims).toHaveLength(5)
    expect(citations).toHaveLength(5)
  })

  it("commits claim creation and required audit writes together", async () => {
    const organizationRecord = await createTestOrganization("claim_commit")
    const service = createAuthorizedEvidenceService({
      createClaimId: () => `eclaim_claim_commit_${organizationRecord.id}`,
    })
    const claim = await Effect.runPromise(
      service.createClaimEffect({
        claimText: "Vendor encrypts customer data at rest.",
        context: {
          requestId: "request_evidence_claim_commit",
        },
        organizationId: organizationRecord.id,
      })
    )
    const persistedClaim = await getClaim(claim.id, organizationRecord.id)
    const claimAuditEvents = await listAuditEvents({
      action: evidenceAuditActions.claimCreated,
      organizationId: organizationRecord.id,
      resourceId: claim.id,
    })

    expect(persistedClaim?.id).toBe(claim.id)
    expect(claimAuditEvents).toHaveLength(1)
    expect(claimAuditEvents[0]).toMatchObject({
      action: evidenceAuditActions.claimCreated,
      organizationId: organizationRecord.id,
      requestId: "request_evidence_claim_commit",
      resourceId: claim.id,
      resourceType: "evidence_claim",
    })
  })

  it("reads a narrow claim link target only in its owning organization", async () => {
    const organizationRecord = await createTestOrganization("claim_link_target")
    const otherOrganization = await createTestOrganization("claim_link_target_other")
    const service = createAuthorizedEvidenceService({
      createClaimId: () => `eclaim_link_target_${organizationRecord.id}`,
    })
    const claim = await Effect.runPromise(
      service.createClaimEffect({
        claimText: "Vendor encrypts customer data at rest.",
        organizationId: organizationRecord.id,
      })
    )
    const target = await Effect.runPromise(
      service.getClaimLinkTargetEffect({
        evidenceClaimId: claim.id,
        organizationId: organizationRecord.id,
      })
    )
    const foreignTarget = await Effect.runPromise(
      service.getClaimLinkTargetEffect({
        evidenceClaimId: claim.id,
        organizationId: otherOrganization.id,
      })
    )

    expect(target).toEqual({
      id: claim.id,
      organizationId: organizationRecord.id,
      workspaceId: null,
    })
    expect(foreignTarget).toBeNull()
  })

  it("rolls back claim creation when required audit recording fails", async () => {
    const organizationRecord = await createTestOrganization("claim_rollback")
    const claimId = `eclaim_claim_rollback_${organizationRecord.id}`
    const service = createAuthorizedEvidenceService({
      createClaimId: () => claimId,
    })
    const error = await Effect.runPromise(
      Effect.flip(
        service.createClaimEffect({
          claimText: "Vendor encrypts customer data at rest.",
          context: {
            requestId: " ",
          },
          organizationId: organizationRecord.id,
        })
      )
    )
    const persistedClaim = await getClaim(claimId, organizationRecord.id)
    const claimAuditEvents = await listAuditEvents({
      action: evidenceAuditActions.claimCreated,
      organizationId: organizationRecord.id,
      resourceId: claimId,
    })

    expect(error).toBeInstanceOf(EvidenceAuditRecordError)
    expect(error._tag).toBe("EvidenceAuditRecordError")
    expect(persistedClaim).toBeNull()
    expect(claimAuditEvents).toEqual([])
  })

  it("commits citation attachment and required audit writes together", async () => {
    const organizationRecord = await createTestOrganization("citation_commit")
    const citationSource = await createTestCitationSource(organizationRecord.id, "citation_commit")
    const service = createAuthorizedEvidenceService({
      createCitationId: () => `ecite_citation_commit_${organizationRecord.id}`,
    })
    const claim = await Effect.runPromise(
      service.createClaimEffect({
        claimText: "Vendor encrypts customer data at rest.",
        organizationId: organizationRecord.id,
      })
    )
    const citation = await Effect.runPromise(
      service.attachCitationEffect({
        context: {
          requestId: "request_evidence_citation_commit",
        },
        documentChunkId: citationSource.documentChunkId,
        documentId: citationSource.documentId,
        documentSourceSpanId: citationSource.documentSourceSpanId,
        documentVersionId: citationSource.documentVersionId,
        evidenceClaimId: claim.id,
        organizationId: organizationRecord.id,
        relation: "supports",
      })
    )
    const persistedCitation = await getCitation(citation.id, organizationRecord.id)
    const citationAuditEvents = await listAuditEvents({
      action: evidenceAuditActions.citationAttached,
      organizationId: organizationRecord.id,
      resourceId: citation.id,
    })

    expect(persistedCitation?.id).toBe(citation.id)
    expect(citationAuditEvents).toHaveLength(1)
    expect(citationAuditEvents[0]).toMatchObject({
      action: evidenceAuditActions.citationAttached,
      organizationId: organizationRecord.id,
      requestId: "request_evidence_citation_commit",
      resourceId: citation.id,
      resourceType: "evidence_citation",
    })
  })

  it("rejects mismatched Documents citation-source keys before citation or audit writes", async () => {
    const organizationRecord = await createTestOrganization("citation_source_mismatch")
    const otherOrganization = await createTestOrganization("citation_source_mismatch_other")
    const citationSource = await createTestCitationSource(
      organizationRecord.id,
      "citation_source_mismatch"
    )
    const siblingSource = await createTestCitationSource(
      organizationRecord.id,
      "citation_source_mismatch_sibling"
    )
    const otherOrganizationSource = await createTestCitationSource(
      otherOrganization.id,
      "citation_source_mismatch_other"
    )
    const service = createAuthorizedEvidenceService({
      createCitationId: () => `ecite_citation_source_mismatch_${organizationRecord.id}`,
    })
    const claim = await Effect.runPromise(
      service.createClaimEffect({
        claimText: "Vendor encrypts customer data at rest.",
        organizationId: organizationRecord.id,
      })
    )
    const baseInput = {
      context: {
        requestId: "request_evidence_citation_source_mismatch",
      },
      documentChunkId: citationSource.documentChunkId,
      documentId: citationSource.documentId,
      documentSourceSpanId: citationSource.documentSourceSpanId,
      documentVersionId: citationSource.documentVersionId,
      evidenceClaimId: claim.id,
      organizationId: organizationRecord.id,
      relation: "supports" as const,
    }
    const mismatches = [
      { documentChunkId: "docchunk_missing" },
      { documentId: "doc_missing" },
      { documentVersionId: "docver_missing" },
      { documentSourceSpanId: "docspan_missing" },
      { documentSourceSpanId: siblingSource.documentSourceSpanId },
      {
        documentChunkId: otherOrganizationSource.documentChunkId,
        documentId: otherOrganizationSource.documentId,
        documentSourceSpanId: otherOrganizationSource.documentSourceSpanId,
        documentVersionId: otherOrganizationSource.documentVersionId,
      },
    ]
    const errors = []

    for (const mismatch of mismatches) {
      errors.push(
        await Effect.runPromise(
          Effect.flip(
            service.attachCitationEffect({
              ...baseInput,
              ...mismatch,
            })
          )
        )
      )
    }

    const persistedCitations = await dbClient.db
      .select()
      .from(evidenceCitation)
      .where(eq(evidenceCitation.evidenceClaimId, claim.id))
    const citationAuditEvents = await dbClient.db
      .select()
      .from(auditEvent)
      .where(
        and(
          eq(auditEvent.organizationId, organizationRecord.id),
          eq(auditEvent.action, evidenceAuditActions.citationAttached)
        )
      )

    expect(errors).toHaveLength(mismatches.length)
    for (const error of errors) {
      expect(error).toBeInstanceOf(EvidenceNotFoundError)
      expect(error._tag).toBe("EvidenceNotFoundError")
    }
    expect(persistedCitations).toEqual([])
    expect(citationAuditEvents).toEqual([])
  })

  it("rolls back citation attachment when required audit recording fails", async () => {
    const organizationRecord = await createTestOrganization("citation_rollback")
    const citationSource = await createTestCitationSource(
      organizationRecord.id,
      "citation_rollback"
    )
    const citationId = `ecite_citation_rollback_${organizationRecord.id}`
    const service = createAuthorizedEvidenceService({
      createCitationId: () => citationId,
    })
    const claim = await Effect.runPromise(
      service.createClaimEffect({
        claimText: "Vendor encrypts customer data at rest.",
        organizationId: organizationRecord.id,
      })
    )
    const error = await Effect.runPromise(
      Effect.flip(
        service.attachCitationEffect({
          context: {
            requestId: " ",
          },
          documentChunkId: citationSource.documentChunkId,
          documentId: citationSource.documentId,
          documentSourceSpanId: citationSource.documentSourceSpanId,
          documentVersionId: citationSource.documentVersionId,
          evidenceClaimId: claim.id,
          organizationId: organizationRecord.id,
          relation: "supports",
        })
      )
    )
    const persistedCitation = await getCitation(citationId, organizationRecord.id)
    const citationAuditEvents = await listAuditEvents({
      action: evidenceAuditActions.citationAttached,
      organizationId: organizationRecord.id,
      resourceId: citationId,
    })

    expect(error).toBeInstanceOf(EvidenceAuditRecordError)
    expect(error._tag).toBe("EvidenceAuditRecordError")
    expect(persistedCitation).toBeNull()
    expect(citationAuditEvents).toEqual([])
  })

  it("commits support-status updates and required audit writes together", async () => {
    const organizationRecord = await createTestOrganization("commit")
    const service = createAuthorizedEvidenceService()
    const claim = await Effect.runPromise(
      service.createClaimEffect({
        claimText: "Vendor encrypts customer data at rest.",
        organizationId: organizationRecord.id,
      })
    )
    const updated = await Effect.runPromise(
      service.updateClaimSupportStatusEffect({
        confidenceScore: 92,
        context: {
          requestId: "request_evidence_transaction_commit",
        },
        evidenceClaimId: claim.id,
        organizationId: organizationRecord.id,
        supportStatus: "supported",
      })
    )
    const persistedClaim = await getClaim(claim.id, organizationRecord.id)
    const supportAuditEvents = await listAuditEvents({
      action: evidenceAuditActions.supportStatusUpdated,
      organizationId: organizationRecord.id,
      resourceId: claim.id,
    })

    expect(updated.supportStatus).toBe("supported")
    expect(updated.confidenceScore).toBe(92)
    expect(persistedClaim?.supportStatus).toBe("supported")
    expect(persistedClaim?.confidenceScore).toBe(92)
    expect(supportAuditEvents).toHaveLength(1)
    expect(supportAuditEvents[0]).toMatchObject({
      action: evidenceAuditActions.supportStatusUpdated,
      organizationId: organizationRecord.id,
      requestId: "request_evidence_transaction_commit",
      resourceId: claim.id,
      resourceType: "evidence_claim",
    })
    expect(supportAuditEvents[0]?.metadataJson).toMatchObject({
      nextConfidenceScore: 92,
      nextSupportStatus: "supported",
      previousConfidenceScore: null,
      previousSupportStatus: "unassessed",
    })
  })

  it("rolls back support-status updates when required audit recording fails", async () => {
    const organizationRecord = await createTestOrganization("rollback")
    const service = createAuthorizedEvidenceService()
    const claim = await Effect.runPromise(
      service.createClaimEffect({
        claimText: "Vendor encrypts customer data at rest.",
        organizationId: organizationRecord.id,
      })
    )
    const error = await Effect.runPromise(
      Effect.flip(
        service.updateClaimSupportStatusEffect({
          confidenceScore: 92,
          context: {
            requestId: " ",
          },
          evidenceClaimId: claim.id,
          organizationId: organizationRecord.id,
          supportStatus: "supported",
        })
      )
    )
    const persistedClaim = await getClaim(claim.id, organizationRecord.id)
    const supportAuditEvents = await listAuditEvents({
      action: evidenceAuditActions.supportStatusUpdated,
      organizationId: organizationRecord.id,
      resourceId: claim.id,
    })

    expect(error).toBeInstanceOf(EvidenceAuditRecordError)
    expect(error._tag).toBe("EvidenceAuditRecordError")
    expect(persistedClaim?.supportStatus).toBe("unassessed")
    expect(persistedClaim?.confidenceScore).toBeNull()
    expect(supportAuditEvents).toEqual([])
  })
})

async function createTestOrganization(label: string) {
  const runId = crypto.randomUUID().slice(0, 8)
  const organizationRecord = buildOrganization({
    id: `org_evidence_service_${label}_${runId}`,
    slug: `evidence-service-${label}-${runId}`,
  })

  createdOrganizationIds.push(organizationRecord.id)

  await dbClient.db.insert(organization).values(organizationRecord)

  return organizationRecord
}

async function createTestCitationSource(organizationId: string, label: string) {
  const runId = crypto.randomUUID().slice(0, 8)
  const documentId = `doc_evidence_${label}_${runId}`
  const documentVersionId = `docver_evidence_${label}_${runId}`
  const documentParseRunId = `docparse_evidence_${label}_${runId}`
  const documentChunkId = `docchunk_evidence_${label}_${runId}`
  const documentSourceSpanId = `docspan_evidence_${label}_${runId}`

  await dbClient.db.insert(document).values({
    id: documentId,
    organizationId,
    sourceType: "fixture",
    title: `Evidence ${label} Source`,
  })
  await dbClient.db.insert(documentVersion).values({
    contentType: "text/plain",
    documentId,
    id: documentVersionId,
    organizationId,
    sourceType: "fixture",
    versionNumber: 1,
  })
  await dbClient.db.insert(documentParseRun).values({
    chunkCount: 1,
    documentId,
    documentVersionId,
    id: documentParseRunId,
    organizationId,
    parserType: "plain_text",
    status: "completed",
  })
  await dbClient.db.insert(documentChunk).values({
    chunkIndex: 0,
    contentText: "All customer data is encrypted at rest.",
    documentId,
    documentParseRunId,
    documentVersionId,
    id: documentChunkId,
    organizationId,
  })
  await dbClient.db.insert(documentSourceSpan).values({
    documentChunkId,
    documentId,
    documentVersionId,
    endOffset: 17,
    id: documentSourceSpanId,
    organizationId,
    spanKind: "text_offset",
    startOffset: 0,
  })

  return {
    documentChunkId,
    documentId,
    documentSourceSpanId,
    documentVersionId,
  }
}

async function getClaim(evidenceClaimId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(evidenceClaim)
    .where(
      and(eq(evidenceClaim.id, evidenceClaimId), eq(evidenceClaim.organizationId, organizationId))
    )
    .limit(1)

  return rows[0] ?? null
}

async function getCitation(evidenceCitationId: string, organizationId: string) {
  const rows = await dbClient.db
    .select()
    .from(evidenceCitation)
    .where(
      and(
        eq(evidenceCitation.id, evidenceCitationId),
        eq(evidenceCitation.organizationId, organizationId)
      )
    )
    .limit(1)

  return rows[0] ?? null
}

async function listAuditEvents(input: {
  readonly action: string
  readonly organizationId: string
  readonly resourceId: string
}) {
  return dbClient.db
    .select()
    .from(auditEvent)
    .where(
      and(
        eq(auditEvent.organizationId, input.organizationId),
        eq(auditEvent.action, input.action),
        eq(auditEvent.resourceId, input.resourceId)
      )
    )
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
    updateClaimSupportStatusEffect: (
      input: Omit<Parameters<typeof service.updateClaimSupportStatusEffect>[0], "authorization">
    ) =>
      service.updateClaimSupportStatusEffect({
        ...input,
        authorization: createEvidenceAuthorization(input.organizationId),
      }),
  }
}

function createEvidenceAuthorization(organizationId: string): EvidenceAccessAuthorizationInput {
  return {
    actor: {
      apiKeyId: `key_${organizationId.trim()}`,
      configId: "org_test",
      environment: "test",
      organizationId: organizationId.trim(),
      type: "api_key",
    },
    permissionGrants: [
      { permissions: ["create", "read", "update"], resource: "evidence_claim" },
      { permissions: ["create", "read"], resource: "evidence_citation" },
    ],
  }
}

function createRootPoolBarrierGenerationReader(expectedCalls: number): EvidenceAiGenerationReader {
  let callCount = 0
  let releaseBarrier!: () => void
  const allCallsStarted = new Promise<void>((resolve) => {
    releaseBarrier = resolve
  })

  return {
    validateGenerationScopeEffect: () =>
      Effect.promise(async () => {
        callCount += 1

        if (callCount === expectedCalls) {
          releaseBarrier()
        }

        await allCallsStarted
        await dbClient.pool.query("select 1")
      }),
  }
}

function createIdSequence(values: readonly string[]): () => string {
  let index = 0

  return () => {
    const value = values[index]
    index += 1

    if (value === undefined || value.length === 0) {
      throw new Error("Test id sequence exhausted.")
    }

    return value
  }
}
