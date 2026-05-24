import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { buildEvidenceCitationSourceRecord } from "./factories/index.js"
import {
  createSupportedEvidenceClaimScenarioEffect,
  EvidenceScenarioInputError,
} from "./scenarios/index.js"

describe("evidence testing scenarios", () => {
  it.effect("creates a supported claim with a citation source", () =>
    Effect.gen(function* () {
      const scenario = yield* createSupportedEvidenceClaimScenarioEffect()
      const citations = yield* scenario.repository.listEvidenceCitationsEffect({
        evidenceClaimId: scenario.claim.id,
        organizationId: scenario.claim.organizationId,
      })

      assert.strictEqual(scenario.claim.supportStatus, "supported")
      assert.strictEqual(scenario.claim.confidenceScore, 0.98)
      assert.strictEqual(scenario.citation.evidenceClaimId, scenario.claim.id)
      assert.strictEqual(scenario.citation.relation, "supports")
      assert.deepStrictEqual(
        scenario.resources.map((resource) => resource.resourceType),
        ["evidence_claim", "evidence_citation", "evidence_citation_source"]
      )
      assert.deepStrictEqual(
        scenario.cleanupHints.map((hint) => hint.resourceType),
        ["evidence_citation", "evidence_claim"]
      )
      assert.deepStrictEqual(
        citations.map((citation) => citation.id),
        [scenario.citation.id]
      )
    })
  )

  it.effect("preserves explicit null workspace overrides", () =>
    Effect.gen(function* () {
      const scenario = yield* createSupportedEvidenceClaimScenarioEffect({
        workspaceId: null,
      })

      assert.strictEqual(scenario.workspaceId, null)
      assert.strictEqual(scenario.claim.workspaceId, null)
      assert.strictEqual(scenario.citation.workspaceId, null)
    })
  )

  it.effect("fails when the citation source belongs to another organization", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        createSupportedEvidenceClaimScenarioEffect({
          organizationId: "org_evidence_scenario",
          source: buildEvidenceCitationSourceRecord({
            documentChunkId: "docchunk_other_org",
            documentId: "doc_other_org",
            documentSourceSpanId: "docspan_other_org",
            documentVersionId: "docver_other_org",
            organizationId: "org_other",
          }),
        })
      )

      assert.instanceOf(error, EvidenceScenarioInputError)
      assert.strictEqual(error.field, "source.organizationId")
    })
  )
})
