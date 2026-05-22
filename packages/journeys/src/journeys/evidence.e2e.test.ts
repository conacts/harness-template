import { Effect } from "effect"

import { createEvidenceSupportFlow, expectAuditActionsFlow } from "../flows/index.js"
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
    expect(result.supportedClaim.supportStatus).toBe("supported")
    expect(result.claims.claims.map((claim) => claim.id)).toContain(result.claim.id)
    expect(result.citations.citations.map((citation) => citation.id)).toContain(result.citation.id)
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
})
