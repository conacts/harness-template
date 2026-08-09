import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

import { setupCodexLocalEnvEffect, setupCodexLocalEnvOrThrow, startCodexEffect } from "./codex.js"
import { CodexExampleEnvMissingError, HarnessFileSystemError } from "./errors.js"

describe("setupCodexLocalEnv", () => {
  it.effect("copies the tracked example env to a local Codex env", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => createTempRepo())

      const codexDir = path.join(repoRoot, ".codex")
      const configPath = path.join(codexDir, "config.toml")

      fs.mkdirSync(codexDir)
      fs.chmodSync(codexDir, 0o755)
      fs.writeFileSync(path.join(codexDir, ".env.example"), "RESEND_API_KEY=\n")
      fs.writeFileSync(configPath, "enabled = false\n")
      fs.chmodSync(configPath, 0o644)

      const result = yield* setupCodexLocalEnvEffect({ repoRoot })

      assert.isTrue(result.created)
      assert.strictEqual(
        fs.readFileSync(path.join(repoRoot, ".codex", ".env.local"), "utf8"),
        "RESEND_API_KEY=\n"
      )
      assert.strictEqual(fileMode(codexDir), 0o755)
      assert.strictEqual(fileMode(configPath), 0o644)
      assert.strictEqual(fileMode(path.join(repoRoot, ".codex", ".env.local")), 0o600)
    })
  )

  it("does not overwrite an existing local Codex env unless forced", () => {
    const repoRoot = createTempRepo()
    const examplePath = path.join(repoRoot, ".codex", ".env.example")
    const targetPath = path.join(repoRoot, ".codex", ".env.local")

    fs.mkdirSync(path.dirname(examplePath))
    fs.chmodSync(path.dirname(examplePath), 0o755)
    fs.writeFileSync(examplePath, "example\n")
    fs.writeFileSync(targetPath, "local\n")

    const skipped = setupCodexLocalEnvOrThrow({ repoRoot })

    assert.isFalse(skipped.created)
    assert.strictEqual(fs.readFileSync(targetPath, "utf8"), "local\n")
    assert.strictEqual(fileMode(path.dirname(targetPath)), 0o755)
    assert.strictEqual(fileMode(targetPath), 0o600)

    const overwritten = setupCodexLocalEnvOrThrow({ force: true, repoRoot })

    assert.isTrue(overwritten.created)
    assert.strictEqual(fs.readFileSync(targetPath, "utf8"), "example\n")
    assert.strictEqual(fileMode(path.dirname(targetPath)), 0o755)
    assert.strictEqual(fileMode(targetPath), 0o600)
  })

  it.effect("preserves the prior target and removes temporary files when replacement fails", () =>
    Effect.gen(function* () {
      const repoRoot = yield* Effect.sync(() => createTempRepo())
      const targetDir = path.join(repoRoot, ".codex")
      const targetPath = path.join(targetDir, ".env.local")

      fs.mkdirSync(targetDir)
      fs.writeFileSync(path.join(targetDir, ".env.example"), "example\n")
      fs.mkdirSync(targetPath)

      const error = yield* Effect.flip(setupCodexLocalEnvEffect({ force: true, repoRoot }))

      assert.instanceOf(error, HarnessFileSystemError)
      assert.isTrue(fs.statSync(targetPath).isDirectory())
      assert.deepStrictEqual(
        fs.readdirSync(targetDir).filter((entry) => entry.startsWith("..env.local.")),
        []
      )
    })
  )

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

  it.effect("repairs local Codex env permissions before reading it", () =>
    Effect.gen(function* () {
      const fixture = yield* Effect.sync(() => {
        const repoRoot = createTempRepo()
        const codexDir = path.join(repoRoot, ".codex")
        const binDir = path.join(repoRoot, "bin")
        const codexExecutable = path.join(binDir, "codex")
        const envPath = path.join(codexDir, ".env.local")

        fs.mkdirSync(codexDir)
        fs.chmodSync(codexDir, 0o755)
        fs.mkdirSync(binDir)
        fs.writeFileSync(envPath, "CODEX_TEST=1\n", { mode: 0o644 })
        fs.chmodSync(envPath, 0o644)
        fs.writeFileSync(codexExecutable, "#!/bin/sh\nexit 0\n", { mode: 0o755 })

        return {
          binDir,
          envPath,
          repoRoot,
        }
      })
      const result = yield* startCodexEffect({
        env: {
          PATH: [fixture.binDir, process.env.PATH].filter(Boolean).join(path.delimiter),
        },
        repoRoot: fixture.repoRoot,
      })

      assert.strictEqual(result.exitCode, 0)
      assert.strictEqual(fileMode(path.dirname(fixture.envPath)), 0o755)
      assert.strictEqual(fileMode(fixture.envPath), 0o600)
    })
  )

  it.effect("rejects a symlinked local Codex env without reading or modifying its target", () =>
    Effect.gen(function* () {
      const fixture = yield* Effect.sync(() => {
        const root = fs.mkdtempSync(path.join(os.tmpdir(), "harness-codex-symlink-"))
        const repoRoot = path.join(root, "repo")
        const codexDir = path.join(repoRoot, ".codex")
        const externalTarget = path.join(root, "external.env")

        fs.mkdirSync(codexDir, { recursive: true })
        fs.writeFileSync(externalTarget, "CODEX_SECRET=foreign\n", { mode: 0o644 })
        fs.chmodSync(externalTarget, 0o644)
        fs.symlinkSync(externalTarget, path.join(codexDir, ".env.local"))

        return {
          externalTarget,
          repoRoot,
        }
      })
      const error = yield* Effect.flip(
        startCodexEffect({
          env: {},
          repoRoot: fixture.repoRoot,
        })
      )

      assert.instanceOf(error, HarnessFileSystemError)
      assert.include(error.message, "not a regular file")
      assert.strictEqual(fs.readFileSync(fixture.externalTarget, "utf8"), "CODEX_SECRET=foreign\n")
      assert.strictEqual(fileMode(fixture.externalTarget), 0o644)
    })
  )
})

function createTempRepo(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "harness-codex-setup-"))
}

function fileMode(filePath: string): number {
  return fs.statSync(filePath).mode & 0o777
}
