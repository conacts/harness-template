import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { ExampleInputError, ExampleSeedEnvironmentError } from "./errors.js"
import { cleanupExampleSeedEffect, runExampleSeedEffect } from "./seed.js"
import { runExampleSeedCliEffect } from "./seed-cli.js"

describe("example seed runner", () => {
  it.effect("runs and cleans up a scenario manifest by run key", () =>
    Effect.gen(function* () {
      const stateDir = yield* createTempDirectoryEffect()
      const run = yield* runExampleSeedEffect({
        env: {},
        runKey: "artifact-demo",
        scenarioName: "artifact-workflow",
        stateDir,
      })

      assert.strictEqual(run.status, "created")
      assert.strictEqual(run.runKey, "artifact-demo")
      assert.strictEqual(run.manifest.id, "artifact-demo")
      assert.strictEqual(run.manifest.name, "artifact-workflow")
      assert.isTrue(fs.existsSync(run.manifestPath))

      const existing = yield* runExampleSeedEffect({
        env: {},
        runKey: "artifact-demo",
        scenarioName: "artifact-workflow",
        stateDir,
      })

      assert.strictEqual(existing.status, "existing")
      assert.deepStrictEqual(existing.manifest.documentIds, run.manifest.documentIds)

      const cleanup = yield* cleanupExampleSeedEffect({
        env: {},
        runKey: "artifact-demo",
        stateDir,
      })

      assert.strictEqual(cleanup.status, "cleaned")
      assert.isAbove(cleanup.cleanupHints.length, 0)
      assert.isFalse(fs.existsSync(run.manifestPath))
    })
  )

  it.effect("treats missing cleanup manifests as an idempotent no-op", () =>
    Effect.gen(function* () {
      const stateDir = yield* createTempDirectoryEffect()
      const cleanup = yield* cleanupExampleSeedEffect({
        env: {},
        runKey: "missing-demo",
        stateDir,
      })

      assert.strictEqual(cleanup.status, "missing")
      assert.deepStrictEqual(cleanup.cleanupHints, [])
    })
  )

  it.effect("rejects scenario mismatches for existing run keys", () =>
    Effect.gen(function* () {
      const stateDir = yield* createTempDirectoryEffect()

      yield* runExampleSeedEffect({
        env: {},
        runKey: "artifact-demo",
        scenarioName: "artifact-workflow",
        stateDir,
      })

      const error = yield* Effect.flip(
        runExampleSeedEffect({
          env: {},
          runKey: "artifact-demo",
          scenarioName: "billing-pilot",
          stateDir,
        })
      )

      assert.instanceOf(error, ExampleInputError)
      assert.include(error.message, "already belongs to scenario artifact-workflow")
    })
  )

  it.effect("refuses to run in production or deployment environments", () =>
    Effect.gen(function* () {
      const stateDir = yield* createTempDirectoryEffect()
      const error = yield* Effect.flip(
        runExampleSeedEffect({
          env: {
            VERCEL: "1",
          },
          runKey: "artifact-demo",
          scenarioName: "artifact-workflow",
          stateDir,
        })
      )

      assert.instanceOf(error, ExampleSeedEnvironmentError)
    })
  )
})

describe("example seed cli", () => {
  it.effect("prints JSON command output", () =>
    Effect.gen(function* () {
      const stateDir = yield* createTempDirectoryEffect()
      const stdout = createBufferedWriter()
      const stderr = createBufferedWriter()
      const result = yield* runExampleSeedCliEffect({
        argv: ["run", "artifact-workflow", "artifact-demo", "--state-dir", stateDir],
        env: {},
        stderr,
        stdout,
      })

      assert.strictEqual(result.exitCode, 0)
      assert.strictEqual(stderr.value(), "")
      assert.include(stdout.value(), '"status": "created"')
      assert.include(stdout.value(), '"runKey": "artifact-demo"')
    })
  )
})

function createTempDirectoryEffect(): Effect.Effect<string> {
  return Effect.sync(() => fs.mkdtempSync(path.join(os.tmpdir(), "example-seed-")))
}

function createBufferedWriter() {
  let output = ""

  return {
    value: () => output,
    write: (chunk: string) => {
      output += chunk
    },
  }
}
