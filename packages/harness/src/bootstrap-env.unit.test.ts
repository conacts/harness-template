import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { setupRootLocalEnvEffect, setupRootLocalEnvOrThrow } from "./bootstrap-env.js"
import { HarnessFileSystemError, HarnessRootEnvExampleMissingError } from "./errors.js"

describe("setupRootLocalEnv", () => {
  it.effect("copies the root example through the private atomic file boundary", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => createTempRepo())

      fs.chmodSync(repoRoot, 0o755)
      fs.writeFileSync(path.join(repoRoot, ".env.example"), "HARNESS_POSTGRES_URL=\n")

      const result = yield* setupRootLocalEnvEffect({ repoRoot })

      assert.isTrue(result.created)
      assert.strictEqual(fs.readFileSync(result.envPath, "utf8"), "HARNESS_POSTGRES_URL=\n")
      assert.strictEqual(fileMode(result.envPath), 0o600)
      assert.strictEqual(fileMode(repoRoot), 0o755)
    })
  )

  it("preserves an existing root env by default, repairs its mode, and supports force", () => {
    const repoRoot = createTempRepo()
    const examplePath = path.join(repoRoot, ".env.example")
    const targetPath = path.join(repoRoot, ".env.local")

    fs.writeFileSync(examplePath, "example\n")
    fs.writeFileSync(targetPath, "local\n", { mode: 0o644 })

    const skipped = setupRootLocalEnvOrThrow({ repoRoot })

    assert.isFalse(skipped.created)
    assert.strictEqual(fs.readFileSync(targetPath, "utf8"), "local\n")
    assert.strictEqual(fileMode(targetPath), 0o600)

    const overwritten = setupRootLocalEnvOrThrow({ force: true, repoRoot })

    assert.isTrue(overwritten.created)
    assert.strictEqual(fs.readFileSync(targetPath, "utf8"), "example\n")
    assert.strictEqual(fileMode(targetPath), 0o600)
  })

  it.effect("fails with a typed error when the root example is missing", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => createTempRepo())
      const error = yield* Effect.flip(setupRootLocalEnvEffect({ repoRoot }))

      assert.instanceOf(error, HarnessRootEnvExampleMissingError)
      assert.include(error.message, "Root example env file is missing:")
    })
  )

  it.effect("preserves a conflicting target and cleans up the private temporary file", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => createTempRepo())
      const targetPath = path.join(repoRoot, ".env.local")

      fs.writeFileSync(path.join(repoRoot, ".env.example"), "example\n")
      fs.mkdirSync(targetPath)

      const error = yield* Effect.flip(
        setupRootLocalEnvEffect({
          force: true,
          repoRoot,
        })
      )

      assert.instanceOf(error, HarnessFileSystemError)
      assert.isTrue(fs.statSync(targetPath).isDirectory())
      assert.deepStrictEqual(
        fs.readdirSync(repoRoot).filter((entry) => entry.startsWith("..env.local.")),
        []
      )
    })
  )
})

function createTempRepo(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "harness-bootstrap-env-"))
}

function fileMode(filePath: string): number {
  return fs.statSync(filePath).mode & 0o777
}
