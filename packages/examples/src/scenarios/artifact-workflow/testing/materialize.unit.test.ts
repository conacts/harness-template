import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { ExampleMaterializerTargetError } from "../../../errors.js"
import {
  createArtifactWorkflowMaterializerTarget,
  createArtifactWorkflowMaterializerTargetEffect,
  validateArtifactWorkflowMaterializerTargetEffect,
} from "./materialize.js"

describe("artifact workflow materializer target safety", () => {
  it.effect("refuses direct materialization without a validated target", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(validateArtifactWorkflowMaterializerTargetEffect({}))

      assert.instanceOf(error, ExampleMaterializerTargetError)
      assert.strictEqual(error.code, "EXAMPLES_MATERIALIZER_TARGET_UNVALIDATED")
    })
  )

  it.effect("refuses shared deployment targets before loading materialized state", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        createArtifactWorkflowMaterializerTargetEffect({
          databaseUrl: "postgres://local:test@127.0.0.1:5432/harness_examples_test",
          harnessDatabaseName: "harness_examples_test",
          harnessWorkspace: "examples-test-workspace",
          nodeEnv: "test",
          vercelEnv: "preview",
        })
      )

      assert.strictEqual(error._tag, "ExampleMaterializerTargetError")
      assert.strictEqual(error.code, "EXAMPLES_MATERIALIZER_TARGET_UNSAFE")
    })
  )

  it.effect("accepts the supported container-local Postgres host", () =>
    Effect.gen(function* () {
      const target = yield* createArtifactWorkflowMaterializerTargetEffect({
        databaseUrl: "postgres://local:test@host.docker.internal:5432/harness_examples_test",
        harnessDatabaseName: "harness_examples_test",
        harnessWorkspace: "examples-test-workspace",
        nodeEnv: "test",
      })

      assert.strictEqual(
        target.databaseUrl,
        "postgres://local:test@host.docker.internal:5432/harness_examples_test"
      )
    })
  )

  it("returns a typed target error for malformed database path escapes", () => {
    let error: unknown

    try {
      createArtifactWorkflowMaterializerTarget({
        databaseUrl: "postgres://local:test@127.0.0.1:5432/harness%ZZ",
        harnessDatabaseName: "harness%ZZ",
        harnessWorkspace: "examples-test-workspace",
        nodeEnv: "test",
      })
    } catch (cause) {
      error = cause
    }

    assert.instanceOf(error, ExampleMaterializerTargetError)
    assert.strictEqual(error.code, "EXAMPLES_MATERIALIZER_TARGET_INVALID")
  })

  it.effect("rejects malformed, remote, missing-name, and wrong-database targets", () =>
    Effect.gen(function* () {
      const inputs = [
        {
          databaseUrl: "not-a-url",
          harnessDatabaseName: "harness_examples_test",
        },
        {
          databaseUrl: "postgres://user:secret@db.example.test:5432/harness_examples_test",
          harnessDatabaseName: "harness_examples_test",
        },
        {
          databaseUrl: "postgres://user:secret@127.0.0.1:5432/harness_examples_test",
          harnessDatabaseName: "",
        },
        {
          databaseUrl: "postgres://user:secret@127.0.0.1:5432/another_database",
          harnessDatabaseName: "harness_examples_test",
        },
      ]

      for (const input of inputs) {
        const error = yield* Effect.flip(
          createArtifactWorkflowMaterializerTargetEffect({
            ...input,
            harnessWorkspace: "examples-test-workspace",
            nodeEnv: "test",
          })
        )
        assert.instanceOf(error, ExampleMaterializerTargetError)
      }
    })
  )
})
