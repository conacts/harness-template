import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import {
  DemoDataInputError,
  DemoDataManifestError,
  DemoDataScenarioExecutionError,
  DemoDataScenarioNotFoundError,
} from "./index.js"

describe("@repo/demo-data errors", () => {
  it.effect("exposes Effect-compatible typed errors", () =>
    Effect.sync(() => {
      const inputError = new DemoDataInputError({
        field: "organizationId",
        message: "Organization id is required.",
      })
      const notFoundError = new DemoDataScenarioNotFoundError({
        scenarioName: "artifact-workflow",
      })
      const executionError = new DemoDataScenarioExecutionError({
        cause: new Error("storage unavailable"),
        scenarioName: "artifact-workflow",
      })
      const manifestError = new DemoDataManifestError({
        manifestId: "demo_manifest_1",
        reason: "missing cleanup hints",
      })

      assert.strictEqual(inputError._tag, "DemoDataInputError")
      assert.strictEqual(inputError.field, "organizationId")
      assert.strictEqual(notFoundError._tag, "DemoDataScenarioNotFoundError")
      assert.match(notFoundError.message, /artifact-workflow/)
      assert.strictEqual(executionError._tag, "DemoDataScenarioExecutionError")
      assert.strictEqual(executionError.scenarioName, "artifact-workflow")
      assert.strictEqual(manifestError._tag, "DemoDataManifestError")
      assert.strictEqual(manifestError.manifestId, "demo_manifest_1")
      assert.strictEqual(manifestError.reason, "missing cleanup hints")
    })
  )
})
