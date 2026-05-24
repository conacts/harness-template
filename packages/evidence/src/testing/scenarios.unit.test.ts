import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createSupportedEvidenceClaimScenarioEffect } from "./scenarios/index.js"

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
        citations.map((citation) => citation.id),
        [scenario.citation.id]
      )
    })
  )
})
