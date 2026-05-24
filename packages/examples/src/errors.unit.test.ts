import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import {
  ExampleInputError,
  ExampleManifestError,
  ExampleScenarioExecutionError,
  ExampleScenarioNotFoundError,
} from "./index.js"

describe("@repo/examples errors", () => {
  it.effect("exposes Effect-compatible typed errors", () =>
    Effect.sync(() => {
      const inputError = new ExampleInputError({
        field: "organizationId",
        message: "Organization id is required.",
      })
      const notFoundError = new ExampleScenarioNotFoundError({
        scenarioName: "artifact-workflow",
      })
      const executionError = new ExampleScenarioExecutionError({
        cause: new Error("storage unavailable"),
        scenarioName: "artifact-workflow",
      })
      const manifestError = new ExampleManifestError({
        manifestId: "demo_manifest_1",
        reason: "missing cleanup hints",
      })

      assert.strictEqual(inputError._tag, "ExampleInputError")
      assert.strictEqual(inputError.field, "organizationId")
      assert.strictEqual(notFoundError._tag, "ExampleScenarioNotFoundError")
      assert.match(notFoundError.message, /artifact-workflow/)
      assert.strictEqual(executionError._tag, "ExampleScenarioExecutionError")
      assert.strictEqual(executionError.scenarioName, "artifact-workflow")
      assert.strictEqual(manifestError._tag, "ExampleManifestError")
      assert.strictEqual(manifestError.manifestId, "demo_manifest_1")
      assert.strictEqual(manifestError.reason, "missing cleanup hints")
    })
  )
})
