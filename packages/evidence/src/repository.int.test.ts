import { Effect } from "effect"
import { afterEach, beforeAll, describe, expect, it } from "vitest"

import {
  document,
  documentChunk,
  documentParseRun,
  documentSourceSpan,
  documentVersion,
  organization,
} from "@repo/db/schema"
import { buildOrganization, cleanupTestDatabaseResources } from "@repo/db/testing"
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

    createdOrganizationIds.push(primaryOrganization.id, otherOrganization.id)

    await dbClient.db.insert(organization).values([primaryOrganization, otherOrganization])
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

    const claim = await Effect.runPromise(
      repository.createEvidenceClaimEffect({
        claimKey: "answer.1",
        claimText: "Vendor encrypts customer data at rest.",
        id: `eclaim_repo_${runId}`,
        organizationId: primaryOrganization.id,
        sourceResourceId: "answer_1",
        sourceResourceType: "sec1_answer",
      })
    )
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

    expect(source?.documentSourceSpanId).toBe(sourceSpanId)
    expect(citation.evidenceClaimId).toBe(claim.id)
    expect(duplicateCitationError).toBeInstanceOf(EvidenceCitationConflictError)
    expect(duplicateCitationError._tag).toBe("EvidenceCitationConflictError")
    expect(citationBySource?.id).toBe(citation.id)
    expect(relatedCitation.relation).toBe("related")
    expect(updated?.supportStatus).toBe("supported")
    expect(updated?.confidenceScore).toBe(95)
    expect(claims.map((record) => record.id)).toEqual([claim.id])
    expect(citations.map((record) => record.id)).toEqual([citation.id, relatedCitation.id])
    expect(limitedCitations.map((record) => record.id)).toEqual([citation.id])
    expect(otherOrganizationClaim).toBeNull()
  })
})
