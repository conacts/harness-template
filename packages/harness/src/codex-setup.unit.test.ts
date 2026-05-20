import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { Result } from "better-result"
import { describe, expect, it } from "vitest"

import { setupCodexConfig, setupCodexConfigOrThrow } from "./codex-setup.js"
import { CodexExampleConfigMissingError } from "./errors.js"

describe("setupCodexConfig", () => {
  it("copies the tracked example config to a local Codex config", () => {
    const repoRoot = createTempRepo()

    fs.mkdirSync(path.join(repoRoot, ".codex.example"))
    fs.writeFileSync(path.join(repoRoot, ".codex.example", "config.toml"), "enabled = false\n")

    const result = setupCodexConfigOrThrow({ repoRoot })

    expect(result.created).toBe(true)
    expect(fs.readFileSync(path.join(repoRoot, ".codex", "config.toml"), "utf8")).toBe(
      "enabled = false\n"
    )
  })

  it("does not overwrite an existing local Codex config unless forced", () => {
    const repoRoot = createTempRepo()
    const examplePath = path.join(repoRoot, ".codex.example", "config.toml")
    const targetPath = path.join(repoRoot, ".codex", "config.toml")

    fs.mkdirSync(path.dirname(examplePath))
    fs.mkdirSync(path.dirname(targetPath))
    fs.writeFileSync(examplePath, "example\n")
    fs.writeFileSync(targetPath, "local\n")

    const skipped = setupCodexConfigOrThrow({ repoRoot })

    expect(skipped.created).toBe(false)
    expect(fs.readFileSync(targetPath, "utf8")).toBe("local\n")

    const overwritten = setupCodexConfigOrThrow({ force: true, repoRoot })

    expect(overwritten.created).toBe(true)
    expect(fs.readFileSync(targetPath, "utf8")).toBe("example\n")
  })

  it("returns a typed error when the tracked example config is missing", () => {
    const repoRoot = createTempRepo()
    const result = setupCodexConfig({ repoRoot })

    expect(Result.isError(result)).toBe(true)

    if (!Result.isError(result)) {
      throw new Error("Expected setupCodexConfig to fail.")
    }

    expect(result.error).toBeInstanceOf(CodexExampleConfigMissingError)
    expect(result.error.message).toContain("Codex example config is missing:")
  })
})

function createTempRepo(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "harness-codex-setup-"))
}
