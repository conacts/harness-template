import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { createEvidenceService } from "./service.js"

describe("createEvidenceService", () => {
  it.effect("returns a health result for the package", () =>
    Effect.gen(function* () {
      const service = createEvidenceService()
      const result = yield* service.checkHealthEffect()

      assert.deepStrictEqual(result, {
        ok: true,
        packageName: "@repo/evidence",
      })
    })
  )
})
