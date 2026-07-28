import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { EvidenceCitationConflictError } from "./errors.js"
import { createMemoryEvidenceRepository, evidenceTestDate } from "./testing/index.js"

describe("memory evidence repository", () => {
  it.effect("mirrors the complete Drizzle claim and citation tuples", () =>
    Effect.gen(function* () {
      const repository = createMemoryEvidenceRepository()
      const timestamp = new Date("2026-07-28T00:00:00.000Z")

      const orderSuffixes = ["x_a", "x😀", "x-a", "x\uE000", "xé"]

      for (const id of orderSuffixes.map((suffix) => `eclaim_tie_${suffix}`)) {
        yield* repository.createEvidenceClaimEffect({
          claimText: id,
          createdAt: timestamp,
          id,
          organizationId: "org_1",
          updatedAt: timestamp,
        })
      }
      for (const [index, id] of orderSuffixes.map((suffix) => `ecite_tie_${suffix}`).entries()) {
        const relation = index % 3 === 0 ? "supports" : index % 3 === 1 ? "contradicts" : "related"

        yield* repository.createEvidenceCitationEffect({
          createdAt: timestamp,
          documentChunkId: `chunk_${id}`,
          documentId: "doc_1",
          documentVersionId: "docver_1",
          evidenceClaimId: "eclaim_tie_x_a",
          id,
          organizationId: "org_1",
          relation,
        })
      }

      const claims = yield* repository.listEvidenceClaimsEffect({
        limit: 10,
        organizationId: "org_1",
      })
      const citations = yield* repository.listEvidenceCitationsEffect({
        evidenceClaimId: "eclaim_tie_x_a",
        organizationId: "org_1",
      })

      assert.deepStrictEqual(
        claims.map((record) => record.id),
        [
          "eclaim_tie_x😀",
          "eclaim_tie_x\uE000",
          "eclaim_tie_xé",
          "eclaim_tie_x_a",
          "eclaim_tie_x-a",
        ]
      )
      assert.deepStrictEqual(
        citations.map((record) => record.id),
        ["ecite_tie_x-a", "ecite_tie_x_a", "ecite_tie_xé", "ecite_tie_x\uE000", "ecite_tie_x😀"]
      )
    })
  )

  it.effect("lists all citations when no limit is provided", () =>
    Effect.gen(function* () {
      const repository = createMemoryEvidenceRepository()

      yield* repository.createEvidenceCitationEffect({
        documentChunkId: "docchunk_1",
        documentId: "doc_1",
        documentVersionId: "docver_1",
        evidenceClaimId: "eclaim_1",
        id: "ecite_1",
        organizationId: "org_1",
        relation: "supports",
      })
      yield* repository.createEvidenceCitationEffect({
        documentChunkId: "docchunk_2",
        documentId: "doc_1",
        documentVersionId: "docver_1",
        evidenceClaimId: "eclaim_1",
        id: "ecite_2",
        organizationId: "org_1",
        relation: "related",
      })

      const allCitations = yield* repository.listEvidenceCitationsEffect({
        evidenceClaimId: "eclaim_1",
        organizationId: "org_1",
      })
      const limitedCitations = yield* repository.listEvidenceCitationsEffect({
        evidenceClaimId: "eclaim_1",
        limit: 1,
        organizationId: "org_1",
      })

      assert.deepStrictEqual(
        allCitations.map((citation) => citation.id),
        ["ecite_1", "ecite_2"]
      )
      assert.deepStrictEqual(
        limitedCitations.map((citation) => citation.id),
        ["ecite_1"]
      )
    })
  )

  it.effect("rejects duplicate citations for the same claim source and relation", () =>
    Effect.gen(function* () {
      const repository = createMemoryEvidenceRepository()
      const baseCitation = {
        documentChunkId: "docchunk_1",
        documentId: "doc_1",
        documentSourceSpanId: null,
        documentVersionId: "docver_1",
        evidenceClaimId: "eclaim_1",
        organizationId: "org_1",
        quoteHash: null,
        quoteText: null,
        relation: "supports" as const,
        workspaceId: null,
      }

      yield* repository.createEvidenceCitationEffect({
        ...baseCitation,
        createdAt: evidenceTestDate,
        id: "ecite_1",
      })
      const error = yield* Effect.flip(
        repository.createEvidenceCitationEffect({
          ...baseCitation,
          createdAt: evidenceTestDate,
          id: "ecite_2",
        })
      )
      const lookup = yield* repository.getEvidenceCitationBySourceEffect(baseCitation)

      assert.strictEqual(error._tag, "EvidenceCitationConflictError")
      assert.ok(error instanceof EvidenceCitationConflictError)
      assert.strictEqual(lookup?.id, "ecite_1")
    })
  )

  it.effect("checks workspace organization ownership links", () =>
    Effect.gen(function* () {
      const repository = createMemoryEvidenceRepository({
        workspaceLinks: [{ id: "workspace_1", organizationId: "org_1" }],
      })

      const workspaceMatch = yield* repository.evidenceWorkspaceBelongsToOrganizationEffect({
        id: "workspace_1",
        organizationId: "org_1",
      })
      const workspaceMismatch = yield* repository.evidenceWorkspaceBelongsToOrganizationEffect({
        id: "workspace_1",
        organizationId: "other_org",
      })
      assert.strictEqual(workspaceMatch, true)
      assert.strictEqual(workspaceMismatch, false)
    })
  )
})
