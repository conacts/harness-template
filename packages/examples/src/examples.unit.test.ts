import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { examplePackageStatus, exampleScenarioNames, isExampleScenarioName } from "./index.js"

describe("@repo/examples shell", () => {
  it.effect("declares incubating package status and scenario vocabulary", () =>
    Effect.sync(() => {
      assert.strictEqual(examplePackageStatus, "incubating")
      assert.deepStrictEqual(exampleScenarioNames, [
        "artifact-workflow",
        "ai-assistant-workspace",
        "billing-pilot",
      ])
      assert.isTrue(isExampleScenarioName("artifact-workflow"))
      assert.isFalse(isExampleScenarioName("unknown"))
    })
  )
})
