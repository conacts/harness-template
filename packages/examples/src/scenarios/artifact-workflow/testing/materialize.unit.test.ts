import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { ExampleMaterializerTargetError } from "../../../errors.js"
import type { ResolvedExample } from "../../../resolved-examples/index.js"
import {
  createArtifactWorkflowMaterializerTargetEffect,
  materializeArtifactWorkflowExampleEffect,
  type ArtifactWorkflowMaterializerTarget,
  type DbClientModule,
} from "./materialize.js"

describe("artifact workflow materializer target safety", () => {
  it.effect("refuses direct materialization without a validated target", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        materializeArtifactWorkflowExampleEffect({
          dbClient: {} as DbClientModule,
          runId: "run-test-123",
          sourceResolvedExample: {} as ResolvedExample,
          target: {} as ArtifactWorkflowMaterializerTarget,
        })
      )

      assert.instanceOf(error, ExampleMaterializerTargetError)
      assert.strictEqual(error.code, "EXAMPLES_MATERIALIZER_TARGET_UNVALIDATED")
    })
  )

  it.effect("refuses shared deployment targets before loading materialized state", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        createArtifactWorkflowMaterializerTargetEffect({
          databaseUrl: "postgres://local:test@127.0.0.1:5432/harness_examples_test",
          harnessWorkspace: "examples-test-workspace",
          nodeEnv: "test",
          vercelEnv: "preview",
        })
      )

      assert.strictEqual(error._tag, "ExampleMaterializerTargetError")
      assert.strictEqual(error.code, "EXAMPLES_MATERIALIZER_TARGET_UNSAFE")
    })
  )
})
