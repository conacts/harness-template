import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "vitest"

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url))
const scriptPath = path.join(repoRoot, "scripts/install-lefthook.mjs")

describe("install-lefthook prepare wrapper", () => {
  it("skips successfully in a Git worktree when lefthook is not installed", () => {
    const binDir = fs.mkdtempSync(path.join(os.tmpdir(), "harness-lefthook-bin-"))
    const gitPath = path.join(binDir, "git")

    fs.writeFileSync(
      gitPath,
      [
        "#!/bin/sh",
        'if [ "$1" = "rev-parse" ] && [ "$2" = "--is-inside-work-tree" ]; then',
        "  exit 0",
        "fi",
        "exit 1",
      ].join("\n")
    )
    fs.chmodSync(gitPath, 0o755)

    const result = spawnSync(process.execPath, [scriptPath], {
      cwd: repoRoot,
      encoding: "utf8",
      env: {
        PATH: binDir,
      },
    })

    expect(result.status).toBe(0)
    expect(result.stdout).toContain("Skipping lefthook install: lefthook binary is not available.")
  })
})
