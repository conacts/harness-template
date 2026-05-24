import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { demoDataPackageStatus, demoScenarioNames, isDemoScenarioName } from "./index.js"

describe("@repo/demo-data shell", () => {
  it.effect("declares incubating package status and scenario vocabulary", () =>
    Effect.sync(() => {
      assert.strictEqual(demoDataPackageStatus, "incubating")
      assert.deepStrictEqual(demoScenarioNames, [
        "artifact-workflow",
        "ai-assistant-workspace",
        "billing-pilot",
      ])
      assert.isTrue(isDemoScenarioName("artifact-workflow"))
      assert.isFalse(isDemoScenarioName("unknown"))
    })
  )
})
