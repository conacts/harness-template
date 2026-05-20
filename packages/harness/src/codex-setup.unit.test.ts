import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { assert, describe, it } from "@effect/vitest"
import { Result } from "better-result"
import { Effect } from "effect"

import { setupCodexConfig, setupCodexConfigEffect, setupCodexConfigOrThrow } from "./codex-setup.js"
import { CodexExampleConfigMissingError } from "./errors.js"

describe("setupCodexConfig", () => {
  it.effect("copies the tracked example config to a local Codex config", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => createTempRepo())

      fs.mkdirSync(path.join(repoRoot, ".codex.example"))
      fs.writeFileSync(path.join(repoRoot, ".codex.example", "config.toml"), "enabled = false\n")

      const result = yield* setupCodexConfigEffect({ repoRoot })

      assert.isTrue(result.created)
      assert.strictEqual(
        fs.readFileSync(path.join(repoRoot, ".codex", "config.toml"), "utf8"),
        "enabled = false\n"
      )
    })
  )

  it("does not overwrite an existing local Codex config unless forced", () => {
    const repoRoot = createTempRepo()
    const examplePath = path.join(repoRoot, ".codex.example", "config.toml")
    const targetPath = path.join(repoRoot, ".codex", "config.toml")

    fs.mkdirSync(path.dirname(examplePath))
    fs.mkdirSync(path.dirname(targetPath))
    fs.writeFileSync(examplePath, "example\n")
    fs.writeFileSync(targetPath, "local\n")

    const skipped = setupCodexConfigOrThrow({ repoRoot })

    assert.isFalse(skipped.created)
    assert.strictEqual(fs.readFileSync(targetPath, "utf8"), "local\n")

    const overwritten = setupCodexConfigOrThrow({ force: true, repoRoot })

    assert.isTrue(overwritten.created)
    assert.strictEqual(fs.readFileSync(targetPath, "utf8"), "example\n")
  })

  it.effect("returns a typed Effect failure when the tracked example config is missing", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => createTempRepo())
      const error = yield* Effect.flip(setupCodexConfigEffect({ repoRoot }))

      assert.instanceOf(error, CodexExampleConfigMissingError)
      assert.include(error.message, "Codex example config is missing:")
    })
  )

  it("keeps Result compatibility wrappers for missing example configs", () => {
    const repoRoot = createTempRepo()
    const result = setupCodexConfig({ repoRoot })

    assert.isTrue(Result.isError(result))

    if (!Result.isError(result)) {
      throw new Error("Expected setupCodexConfig to fail.")
    }

    assert.instanceOf(result.error, CodexExampleConfigMissingError)
    assert.include(result.error.message, "Codex example config is missing:")
  })

  it("throws tagged errors from OrThrow compatibility wrappers", () => {
    const repoRoot = createTempRepo()

    assert.throws(() => setupCodexConfigOrThrow({ repoRoot }), CodexExampleConfigMissingError)
  })
})

function createTempRepo(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "harness-codex-setup-"))
}
