import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { buildEvidenceClaimRecord } from "../testing/factories/index.js"
import { createMemoryEvidenceRepository } from "../testing/repository.js"
import { createEvidenceService } from "./factory.js"

describe("evidence resource link reader", () => {
  it.effect("returns only the owner scope for an organization claim", () =>
    Effect.gen(function* () {
      const service = createEvidenceService({
        getRepository: () =>
          createMemoryEvidenceRepository({
            claims: [buildEvidenceClaimRecord()],
          }),
        persistenceMode: "direct",
      })

      const target = yield* service.getClaimLinkTargetEffect({
        evidenceClaimId: "eclaim_test",
        organizationId: "org_test",
      })
      const foreign = yield* service.getClaimLinkTargetEffect({
        evidenceClaimId: "eclaim_test",
        organizationId: "org_other",
      })

      assert.deepStrictEqual(target, {
        id: "eclaim_test",
        organizationId: "org_test",
        workspaceId: "workspace_test",
      })
      assert.isNull(foreign)
    })
  )
})
