import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import {
  aiGeneration,
  document,
  documentChunk,
  documentParseRun,
  documentSourceSpan,
  documentVersion,
  organization,
  workspace,
} from "@repo/db/schema"
import {
  buildAiGeneration,
  buildOrganization,
  buildWorkspace,
  cleanupTestDatabaseResources,
} from "@repo/db/testing"
import { loadResolvedHarnessEnv } from "@repo/harness/testing/env"

import { EvidenceCitationConflictError } from "./errors.js"
import { createDrizzleEvidenceRepository, type EvidenceRepository } from "./repository.js"

type DbClientModule = typeof import("@repo/db/client")

let dbClient: DbClientModule
let repository: EvidenceRepository

const createdOrganizationIds: string[] = []

beforeAll(async () => {
  loadResolvedHarnessEnv()
  dbClient = await import("@repo/db/client")
  repository = createDrizzleEvidenceRepository(dbClient.db)

  await dbClient.pool.query("select 1")
})

afterEach(async () => {
  await cleanupTestDatabaseResources(dbClient.pool, {
    organizationIds: createdOrganizationIds,
  })

  createdOrganizationIds.length = 0
})

describe("Drizzle evidence repository", () => {
  it("persists claims and citations scoped to citeable document sources", async () => {
    const runId = crypto.randomUUID().slice(0, 8)
    const primaryOrganization = buildOrganization({
      id: `org_evidence_repo_${runId}_primary`,
      slug: `evidence-repo-${runId}-primary`,
    })
    const otherOrganization = buildOrganization({
      id: `org_evidence_repo_${runId}_other`,
      slug: `evidence-repo-${runId}-other`,
    })
    const documentId = `doc_evidence_repo_${runId}`
    const documentVersionId = `docver_evidence_repo_${runId}`
    const parseRunId = `docparse_evidence_repo_${runId}`
    const chunkId = `docchunk_evidence_repo_${runId}`
    const sourceSpanId = `docspan_evidence_repo_${runId}`
    const primaryWorkspace = buildWorkspace({
      id: `workspace_evidence_repo_${runId}`,
      organizationId: primaryOrganization.id,
      slug: `evidence-repo-${runId}`,
    })
    const primaryAiGeneration = buildAiGeneration({
      id: `ai_gen_evidence_repo_${runId}`,
      organizationId: primaryOrganization.id,
      workspaceId: primaryWorkspace.id,
    })

    createdOrganizationIds.push(primaryOrganization.id, otherOrganization.id)

    await dbClient.db.insert(organization).values([primaryOrganization, otherOrganization])
    await dbClient.db.insert(workspace).values(primaryWorkspace)
    await dbClient.db.insert(aiGeneration).values(primaryAiGeneration)
    await dbClient.db.insert(document).values({
      id: documentId,
      organizationId: primaryOrganization.id,
      sourceType: "fixture",
      title: "Security Policy",
    })
    await dbClient.db.insert(documentVersion).values({
      contentType: "text/plain",
      documentId,
      id: documentVersionId,
      organizationId: primaryOrganization.id,
      sourceType: "fixture",
      versionNumber: 1,
    })
    await dbClient.db.insert(documentParseRun).values({
      documentId,
      documentVersionId,
      id: parseRunId,
      organizationId: primaryOrganization.id,
      parserType: "plain_text",
      status: "completed",
    })
    await dbClient.db.insert(documentChunk).values({
      chunkIndex: 0,
      contentText: "All customer data is encrypted at rest.",
      documentId,
      documentParseRunId: parseRunId,
      documentVersionId,
      id: chunkId,
      organizationId: primaryOrganization.id,
    })
    await dbClient.db.insert(documentSourceSpan).values({
      documentChunkId: chunkId,
      documentId,
      documentVersionId,
      endOffset: 39,
      id: sourceSpanId,
      organizationId: primaryOrganization.id,
      spanKind: "text_offset",
      startOffset: 0,
    })

    const workspaceMatches = await Effect.runPromise(
      repository.evidenceWorkspaceBelongsToOrganizationEffect({
        id: primaryWorkspace.id,
        organizationId: primaryOrganization.id,
      })
    )
    const workspaceMismatch = await Effect.runPromise(
      repository.evidenceWorkspaceBelongsToOrganizationEffect({
        id: primaryWorkspace.id,
        organizationId: otherOrganization.id,
      })
    )
    const claim = await Effect.runPromise(
      repository.createEvidenceClaimEffect({
        aiGenerationId: primaryAiGeneration.id,
        claimKey: "answer.1",
        claimText: "Vendor encrypts customer data at rest.",
        id: `eclaim_repo_${runId}`,
        organizationId: primaryOrganization.id,
        sourceResourceId: "answer_1",
        sourceResourceType: "sec1_answer",
        workspaceId: primaryWorkspace.id,
      })
    )
    const orderingTimestamp = new Date("2026-07-28T00:00:00.000Z")
    const orderingSuffixes = ["x_a", "x-a", "xé"]
    const orderingClaimId = `eclaim_order_${runId}_x_a`
    const orderingClaimIds = orderingSuffixes.map((suffix) => `eclaim_order_${runId}_${suffix}`)
    for (const id of orderingClaimIds) {
      await Effect.runPromise(
        repository.createEvidenceClaimEffect({
          claimText: `Ordering claim ${id}`,
          createdAt: orderingTimestamp,
          id,
          organizationId: primaryOrganization.id,
          sourceResourceId: "ordering",
          sourceResourceType: "repository-test",
          updatedAt: orderingTimestamp,
        })
      )
    }
    const orderingCitationInputs = orderingSuffixes.map((suffix, index) => {
      const relation: "supports" | "contradicts" | "related" =
        index % 3 === 0 ? "supports" : index % 3 === 1 ? "contradicts" : "related"

      return {
        id: `ecite_order_${runId}_${suffix}`,
        relation,
      }
    })
    for (const { id, relation } of orderingCitationInputs) {
      await Effect.runPromise(
        repository.createEvidenceCitationEffect({
          createdAt: orderingTimestamp,
          documentChunkId: chunkId,
          documentId,
          documentVersionId,
          evidenceClaimId: orderingClaimId,
          id,
          organizationId: primaryOrganization.id,
          relation,
        })
      )
    }
    const source = await Effect.runPromise(
      repository.getEvidenceCitationSourceEffect({
        documentChunkId: chunkId,
        documentId,
        documentSourceSpanId: sourceSpanId,
        documentVersionId,
        organizationId: primaryOrganization.id,
      })
    )
    const citation = await Effect.runPromise(
      repository.createEvidenceCitationEffect({
        documentChunkId: chunkId,
        documentId,
        documentSourceSpanId: sourceSpanId,
        documentVersionId,
        evidenceClaimId: claim.id,
        id: `ecite_repo_${runId}`,
        organizationId: primaryOrganization.id,
        quoteHash: "sha256:quote",
        quoteText: "All customer data is encrypted at rest.",
        relation: "supports",
      })
    )
    const duplicateCitationError = await Effect.runPromise(
      Effect.flip(
        repository.createEvidenceCitationEffect({
          documentChunkId: chunkId,
          documentId,
          documentSourceSpanId: sourceSpanId,
          documentVersionId,
          evidenceClaimId: claim.id,
          id: `ecite_repo_${runId}_duplicate`,
          organizationId: primaryOrganization.id,
          quoteHash: "sha256:quote-duplicate",
          quoteText: "All customer data is encrypted at rest.",
          relation: "supports",
        })
      )
    )
    const citationBySource = await Effect.runPromise(
      repository.getEvidenceCitationBySourceEffect({
        documentChunkId: chunkId,
        documentSourceSpanId: sourceSpanId,
        evidenceClaimId: claim.id,
        organizationId: primaryOrganization.id,
        relation: "supports",
      })
    )
    const relatedCitation = await Effect.runPromise(
      repository.createEvidenceCitationEffect({
        documentChunkId: chunkId,
        documentId,
        documentSourceSpanId: sourceSpanId,
        documentVersionId,
        evidenceClaimId: claim.id,
        id: `ecite_repo_${runId}_related`,
        organizationId: primaryOrganization.id,
        relation: "related",
      })
    )
    const nullSpanCitation = await Effect.runPromise(
      repository.createEvidenceCitationEffect({
        documentChunkId: chunkId,
        documentId,
        documentVersionId,
        evidenceClaimId: claim.id,
        id: `ecite_repo_${runId}_null_span`,
        organizationId: primaryOrganization.id,
        relation: "contradicts",
      })
    )
    const duplicateNullSpanCitationError = await Effect.runPromise(
      Effect.flip(
        repository.createEvidenceCitationEffect({
          documentChunkId: chunkId,
          documentId,
          documentVersionId,
          evidenceClaimId: claim.id,
          id: `ecite_repo_${runId}_null_span_duplicate`,
          organizationId: primaryOrganization.id,
          relation: "contradicts",
        })
      )
    )
    const updated = await Effect.runPromise(
      repository.updateEvidenceClaimSupportStatusEffect({
        evidenceClaimId: claim.id,
        organizationId: primaryOrganization.id,
        values: {
          confidenceScore: 95,
          supportStatus: "supported",
        },
      })
    )
    const claims = await Effect.runPromise(
      repository.listEvidenceClaimsEffect({
        limit: 10,
        organizationId: primaryOrganization.id,
        sourceResourceId: "answer_1",
        sourceResourceType: "sec1_answer",
      })
    )
    const citations = await Effect.runPromise(
      repository.listEvidenceCitationsEffect({
        evidenceClaimId: claim.id,
        organizationId: primaryOrganization.id,
      })
    )
    const limitedCitations = await Effect.runPromise(
      repository.listEvidenceCitationsEffect({
        evidenceClaimId: claim.id,
        limit: 1,
        organizationId: primaryOrganization.id,
      })
    )
    const otherOrganizationClaim = await Effect.runPromise(
      repository.getEvidenceClaimEffect({
        evidenceClaimId: claim.id,
        organizationId: otherOrganization.id,
      })
    )
    const orderingClaims = await Effect.runPromise(
      repository.listEvidenceClaimsEffect({
        limit: 10,
        organizationId: primaryOrganization.id,
        sourceResourceId: "ordering",
        sourceResourceType: "repository-test",
      })
    )
    const orderingCitations = await Effect.runPromise(
      repository.listEvidenceCitationsEffect({
        evidenceClaimId: orderingClaimId,
        organizationId: primaryOrganization.id,
      })
    )

    expect(workspaceMatches).toBe(true)
    expect(workspaceMismatch).toBe(false)
    expect(source?.documentSourceSpanId).toBe(sourceSpanId)
    expect(claim.workspaceId).toBe(primaryWorkspace.id)
    expect(claim.aiGenerationId).toBe(primaryAiGeneration.id)
    expect(citation.evidenceClaimId).toBe(claim.id)
    expect(duplicateCitationError).toBeInstanceOf(EvidenceCitationConflictError)
    expect(duplicateCitationError._tag).toBe("EvidenceCitationConflictError")
    expect(citationBySource?.id).toBe(citation.id)
    expect(relatedCitation.relation).toBe("related")
    expect(nullSpanCitation.documentSourceSpanId).toBeNull()
    expect(duplicateNullSpanCitationError).toBeInstanceOf(EvidenceCitationConflictError)
    expect(duplicateNullSpanCitationError._tag).toBe("EvidenceCitationConflictError")
    expect(updated?.supportStatus).toBe("supported")
    expect(updated?.confidenceScore).toBe(95)
    expect(claims.map((record) => record.id)).toEqual([claim.id])
    expect(citations.map((record) => record.id)).toEqual([
      citation.id,
      relatedCitation.id,
      nullSpanCitation.id,
    ])
    expect(limitedCitations.map((record) => record.id)).toEqual([citation.id])
    expect(otherOrganizationClaim).toBeNull()
    expect(orderingClaims.map((record) => record.id)).toEqual([
      `eclaim_order_${runId}_xé`,
      `eclaim_order_${runId}_x_a`,
      `eclaim_order_${runId}_x-a`,
    ])
    expect(orderingCitations.map((record) => record.id)).toEqual([
      `ecite_order_${runId}_x-a`,
      `ecite_order_${runId}_x_a`,
      `ecite_order_${runId}_xé`,
    ])
  })
})
