import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { assert, describe, it } from "@effect/vitest"
import { Result } from "better-result"
import { Effect } from "effect"

import { formatHarnessCliError, runHarnessCli, runHarnessCliEffect } from "./cli-runner.js"
import { CodexExampleConfigMissingError, HarnessUsageError } from "../errors.js"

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
      assert.include(stdout.value(), "Usage: pnpm harness <command>")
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
      assert.include(formatHarnessCliError(error), "Usage: pnpm harness <command>")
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

      assert.instanceOf(error, CodexExampleConfigMissingError)
      assert.include(formatHarnessCliError(error), "Codex example config is missing:")
    })
  )

  it("keeps Result compatibility wrappers", async () => {
    const stdout = createBufferedWriter()
    const result = await runHarnessCli({
      argv: ["--help"],
      cwd: process.cwd(),
      env: {},
      stdout,
    })

    assert.isFalse(Result.isError(result))

    if (Result.isError(result)) {
      throw result.error
    }

    assert.strictEqual(result.value.exitCode, 0)
    assert.include(stdout.value(), "Usage: pnpm harness <command>")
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
