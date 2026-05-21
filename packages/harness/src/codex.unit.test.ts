import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { setupCodexLocalEnvEffect, setupCodexLocalEnvOrThrow } from "./codex.js"
import { CodexExampleEnvMissingError } from "./errors.js"

describe("setupCodexLocalEnv", () => {
  it.effect("copies the tracked example env to a local Codex env", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => createTempRepo())

      fs.mkdirSync(path.join(repoRoot, ".codex"))
      fs.writeFileSync(path.join(repoRoot, ".codex", ".env.example"), "RESEND_API_KEY=\n")

      const result = yield* setupCodexLocalEnvEffect({ repoRoot })

      assert.isTrue(result.created)
      assert.strictEqual(
        fs.readFileSync(path.join(repoRoot, ".codex", ".env.local"), "utf8"),
        "RESEND_API_KEY=\n"
      )
    })
  )

  it("does not overwrite an existing local Codex env unless forced", () => {
    const repoRoot = createTempRepo()
    const examplePath = path.join(repoRoot, ".codex", ".env.example")
    const targetPath = path.join(repoRoot, ".codex", ".env.local")

    fs.mkdirSync(path.dirname(examplePath))
    fs.writeFileSync(examplePath, "example\n")
    fs.writeFileSync(targetPath, "local\n")

    const skipped = setupCodexLocalEnvOrThrow({ repoRoot })

    assert.isFalse(skipped.created)
    assert.strictEqual(fs.readFileSync(targetPath, "utf8"), "local\n")

    const overwritten = setupCodexLocalEnvOrThrow({ force: true, repoRoot })

    assert.isTrue(overwritten.created)
    assert.strictEqual(fs.readFileSync(targetPath, "utf8"), "example\n")
  })

  it.effect("returns a typed Effect failure when the tracked example env is missing", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => createTempRepo())
      const error = yield* Effect.flip(setupCodexLocalEnvEffect({ repoRoot }))

      assert.instanceOf(error, CodexExampleEnvMissingError)
      assert.include(error.message, "Codex example env file is missing:")
    })
  )

  it("throws tagged errors from OrThrow compatibility wrappers", () => {
    const repoRoot = createTempRepo()

    assert.throws(() => setupCodexLocalEnvOrThrow({ repoRoot }), CodexExampleEnvMissingError)
  })
})

function createTempRepo(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "harness-codex-setup-"))
}
