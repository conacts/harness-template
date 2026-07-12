import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import {
  ExampleExecutionError,
  ExampleInputError,
  ExampleMaterializationProjectionError,
  ExampleNotFoundError,
  ResolvedExampleError,
} from "./index.js"

describe("@repo/examples errors", () => {
  it.effect("exposes Effect-compatible typed errors", () =>
    Effect.sync(() => {
      const inputError = new ExampleInputError({
        field: "organizationId",
        message: "Organization id is required.",
      })
      const notFoundError = new ExampleNotFoundError({
        exampleName: "artifact-workflow",
      })
      const executionError = new ExampleExecutionError({
        cause: new Error("storage unavailable"),
        exampleName: "artifact-workflow",
      })
      const resolvedExampleError = new ResolvedExampleError({
        resolvedExampleId: "resolved_example_1",
        reason: "missing cleanup hints",
      })
      const projectionError = new ExampleMaterializationProjectionError({
        code: "EXAMPLES_MATERIALIZATION_CLEANUP_HINT_MISSING",
        message: "Created materialization resources require cleanup hints.",
        resourceKey: "workspace:workspace_1",
      })

      assert.strictEqual(inputError._tag, "ExampleInputError")
      assert.strictEqual(inputError.field, "organizationId")
      assert.strictEqual(notFoundError._tag, "ExampleNotFoundError")
      assert.match(notFoundError.message, /artifact-workflow/)
      assert.strictEqual(executionError._tag, "ExampleExecutionError")
      assert.strictEqual(executionError.exampleName, "artifact-workflow")
      assert.strictEqual(resolvedExampleError._tag, "ResolvedExampleError")
      assert.strictEqual(resolvedExampleError.resolvedExampleId, "resolved_example_1")
      assert.strictEqual(resolvedExampleError.reason, "missing cleanup hints")
      assert.strictEqual(projectionError._tag, "ExampleMaterializationProjectionError")
      assert.strictEqual(projectionError.resourceKey, "workspace:workspace_1")
    })
  )
})
