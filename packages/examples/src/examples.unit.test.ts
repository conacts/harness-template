import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import {
  defaultExampleScenarioName,
  examplePackageStatus,
  exampleScenarioNames,
  isExampleScenarioName,
} from "./index.js"

describe("@repo/examples shell", () => {
  it.effect("declares incubating package status and scenario vocabulary", () =>
    Effect.sync(() => {
      assert.strictEqual(examplePackageStatus, "incubating")
      assert.deepStrictEqual(exampleScenarioNames, [
        "artifact-workflow",
        "ai-assistant-workspace",
        "billing-pilot",
      ])
      assert.strictEqual(defaultExampleScenarioName, "artifact-workflow")
      assert.isTrue(exampleScenarioNames.includes(defaultExampleScenarioName))
      assert.isTrue(isExampleScenarioName("artifact-workflow"))
      assert.isFalse(isExampleScenarioName("unknown"))
    })
  )
})
