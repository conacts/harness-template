import { Effect } from "effect"

import {
  createEvidenceSupportFlow,
  expectAuditActionsFlow,
  expectEvidenceForeignCitationSourceDeniedFlow,
} from "../flows/index.js"
import { createOrganizationAdminWorkspaceJourney } from "../scenario.js"
import { describe, expect, test } from "../test.js"

describe("evidence API journey", () => {
  test("links parsed document chunks to supported evidence claims", async ({ scenario }) => {
    const result = await Effect.runPromise(
      Effect.gen(function* () {
        const evidence = yield* createEvidenceSupportFlow({ scenario })
        const audit = yield* expectAuditActionsFlow({
          expectedActions: [
            "document.created",
            "document.parse.completed",
            "document.parse.started",
            "document.version.created",
            "evidence.citation.attached",
            "evidence.claim.created",
            "evidence.claim.support_status.updated",
            "workspace.created",
          ],
          organizationId: scenario.organizationId,
        })

        return {
          ...evidence,
          auditActions: audit.actions,
        }
      })
    )

    expect(result.document.organizationId).toBe(scenario.organizationId)
    expect(result.version.documentId).toBe(result.document.id)
    expect(result.parsed.parseRun.status).toBe("completed")
    expect(result.chunks.chunks.map((chunk) => chunk.id)).toContain(result.chunk.id)
    expect(result.claim.sourceResourceId).toBe(result.document.id)
    expect(result.claim.workspaceId).toBe(scenario.workspaceId)
    expect(result.citation.evidenceClaimId).toBe(result.claim.id)
    expect(result.citation.documentChunkId).toBe(result.chunk.id)
    expect(result.citation.documentSourceSpanId).toBe(result.sourceSpan.id)
    expect(result.duplicateCitationConflict).toEqual({
      code: "EVIDENCE_CITATION_CONFLICT",
      status: 409,
    })
    expect(result.supportedClaim.supportStatus).toBe("supported")
    expect(result.unchangedSupportConflict).toEqual({
      code: "EVIDENCE_CLAIM_UNCHANGED",
      status: 409,
    })
    expect(result.bundle.claim.id).toBe(result.claim.id)
    expect(result.bundle.citationCount).toBe(1)
    expect(result.bundle.citations.map((citation) => citation.id)).toEqual([result.citation.id])
    expect(result.bundle.sourceResource).toEqual({
      id: result.document.id,
      type: "document",
    })
    expect(result.bundle.supportStatus).toBe("supported")
    expect(result.claims.claims.map((claim) => claim.id)).toContain(result.claim.id)
    expect(result.citations.citations.map((citation) => citation.id)).toContain(result.citation.id)
    expect(
      result.auditActions.filter((action) => action === "evidence.citation.attached")
    ).toHaveLength(1)
    expect(
      result.auditActions.filter((action) => action === "evidence.claim.support_status.updated")
    ).toHaveLength(1)
    expect(result.auditActions).toEqual(
      expect.arrayContaining([
        "document.created",
        "document.parse.completed",
        "document.parse.started",
        "document.version.created",
        "evidence.citation.attached",
        "evidence.claim.created",
        "evidence.claim.support_status.updated",
        "workspace.created",
      ])
    )
  })

  test("denies a substituted foreign citation source before citation side effects", async ({
    scenario,
  }) => {
    const foreignScenario = await createOrganizationAdminWorkspaceJourney()

    try {
      const foreignEvidence = await Effect.runPromise(
        createEvidenceSupportFlow({ scenario: foreignScenario })
      )
      const result = await Effect.runPromise(
        expectEvidenceForeignCitationSourceDeniedFlow({
          foreignSource: {
            documentChunkId: foreignEvidence.chunk.id,
            documentId: foreignEvidence.document.id,
            documentSourceSpanId: foreignEvidence.sourceSpan.id,
            documentVersionId: foreignEvidence.version.id,
          },
          scenario,
        })
      )

      expect(result.denial).toEqual({
        code: "EVIDENCE_RESOURCE_NOT_FOUND",
        status: 404,
      })
      expect(result.mutationState).toEqual({
        auditActions: [],
        citationIds: [],
      })
    } finally {
      await foreignScenario.cleanup()
    }
  })
})
