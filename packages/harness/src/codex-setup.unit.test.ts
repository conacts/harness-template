import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { describe, expect, it } from "vitest"

import { setupCodexConfig } from "./codex-setup.js"

describe("setupCodexConfig", () => {
  it("copies the tracked example config to a local Codex config", () => {
    const repoRoot = createTempRepo()

    fs.mkdirSync(path.join(repoRoot, ".codex.example"))
    fs.writeFileSync(path.join(repoRoot, ".codex.example", "config.toml"), "enabled = false\n")

    const result = setupCodexConfig({ repoRoot })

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

    const skipped = setupCodexConfig({ repoRoot })

    expect(skipped.created).toBe(false)
    expect(fs.readFileSync(targetPath, "utf8")).toBe("local\n")

    const overwritten = setupCodexConfig({ force: true, repoRoot })

    expect(overwritten.created).toBe(true)
    expect(fs.readFileSync(targetPath, "utf8")).toBe("example\n")
  })
})

function createTempRepo(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "harness-codex-setup-"))
}
