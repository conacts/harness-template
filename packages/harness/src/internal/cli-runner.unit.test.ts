import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { formatHarnessCliError, mergeHarnessExecEnv, runHarnessCliEffect } from "./cli-runner.js"
import {
  CodexExampleEnvMissingError,
  CodexLocalEnvMissingError,
  HarnessUsageError,
} from "../errors.js"

describe("runHarnessCli", () => {
  it.effect("prints usage for help requests", () =>
    Effect.gen(function* () {
      const stdout = createBufferedWriter()
      const result = yield* runHarnessCliEffect({
        argv: ["--help"],
        cwd: process.cwd(),
        env: {},
        stdout,
      })

      assert.strictEqual(result.exitCode, 0)
      assert.include(stdout.value(), "USAGE")
      assert.include(stdout.value(), "harness <subcommand> [flags]")
      assert.include(stdout.value(), "SUBCOMMANDS")
    })
  )

  it.effect("returns usage errors for invalid commands", () =>
    Effect.gen(function* () {
      const error = yield* Effect.flip(
        runHarnessCliEffect({
          argv: ["missing"],
          cwd: process.cwd(),
          env: {},
          stdout: createBufferedWriter(),
        })
      )

      assert.instanceOf(error, HarnessUsageError)
      assert.include(formatHarnessCliError(error), "harness <subcommand> [flags]")
      assert.include(formatHarnessCliError(error), 'Unknown subcommand "missing"')
    })
  )

  it.effect("returns typed command errors from harness command boundaries", () =>
    Effect.gen(function* () {
      const cwd = yield* Effect.sync(() => fs.mkdtempSync(path.join(os.tmpdir(), "harness-cli-")))
      const error = yield* Effect.flip(
        runHarnessCliEffect({
          argv: ["codex", "setup"],
          cwd,
          env: {},
          stdout: createBufferedWriter(),
        })
      )

      assert.instanceOf(error, CodexExampleEnvMissingError)
      assert.include(formatHarnessCliError(error), "Codex example env file is missing:")
    })
  )

  it.effect("returns typed command errors when Codex is started before local env setup", () =>
    Effect.gen(function* () {
      const cwd = yield* Effect.sync(() => fs.mkdtempSync(path.join(os.tmpdir(), "harness-cli-")))
      const error = yield* Effect.flip(
        runHarnessCliEffect({
          argv: ["codex", "start"],
          cwd,
          env: {},
          stdout: createBufferedWriter(),
        })
      )

      assert.instanceOf(error, CodexLocalEnvMissingError)
      assert.include(formatHarnessCliError(error), "Local Codex env file is missing.")
    })
  )

  it.effect("runs and cleans up a local demo-data seed manifest by run key", () =>
    Effect.gen(function* () {
      const cwd = process.cwd()
      const runKey = yield* Effect.sync(() => `artifact-demo-${Date.now()}`)
      const runStdout = createBufferedWriter()
      const runResult = yield* runHarnessCliEffect({
        argv: ["demo-data", "run", "artifact-workflow", runKey],
        cwd,
        env: process.env,
        stdout: runStdout,
      })
      const repoRoot = path.resolve(cwd, "../..")
      const manifestPath = path.join(repoRoot, ".harness", "local", "demo-data", `${runKey}.json`)

      assert.strictEqual(runResult.exitCode, 0)
      assert.include(runStdout.value(), '"status": "created"')
      assert.include(runStdout.value(), `"runKey": "${runKey}"`)
      assert.isTrue(fs.existsSync(manifestPath))
      assert.include(fs.readFileSync(manifestPath, "utf8"), `"id": "${runKey}"`)

      const secondRunStdout = createBufferedWriter()
      const secondRunResult = yield* runHarnessCliEffect({
        argv: ["seed", "run", "artifact-workflow", runKey],
        cwd,
        env: process.env,
        stdout: secondRunStdout,
      })

      assert.strictEqual(secondRunResult.exitCode, 0)
      assert.include(secondRunStdout.value(), '"status": "existing"')

      const cleanupStdout = createBufferedWriter()
      const cleanupResult = yield* runHarnessCliEffect({
        argv: ["demo-data", "cleanup", runKey],
        cwd,
        env: process.env,
        stdout: cleanupStdout,
      })

      assert.strictEqual(cleanupResult.exitCode, 0)
      assert.include(cleanupStdout.value(), '"status": "cleaned"')
      assert.include(cleanupStdout.value(), '"cleanupHints"')
      assert.isFalse(fs.existsSync(manifestPath))
    })
  )
})

describe("mergeHarnessExecEnv", () => {
  it("lets explicit shell values override generated runtime values", () => {
    const env = mergeHarnessExecEnv({
      nodeExtraCaCerts: "/certs/portless-ca.pem",
      runtimeEnv: {
        DATABASE_URL: "postgres://generated/runtime",
        HARNESS_WORKSPACE: "generated",
        NEXT_PUBLIC_API_URL: "https://generated.localhost",
      },
      shellEnv: {
        DATABASE_URL: "postgres://shell/override",
        HARNESS_WORKSPACE: "shell",
      },
    })

    assert.strictEqual(env.DATABASE_URL, "postgres://shell/override")
    assert.strictEqual(env.HARNESS_WORKSPACE, "shell")
    assert.strictEqual(env.NEXT_PUBLIC_API_URL, "https://generated.localhost")
    assert.strictEqual(env.NODE_EXTRA_CA_CERTS, "/certs/portless-ca.pem")
  })
})

function createBufferedWriter() {
  let output = ""

  return {
    value: () => output,
    write: (chunk: string) => {
      output += chunk
    },
  }
}
