import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "vitest"

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url))
const sourceScriptPath = path.join(repoRoot, "scripts/check-architecture-contract.mjs")

describe("architecture contract checker", () => {
  it("ignores transient harness browser profile state", () => {
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "harness-architecture-check-"))

    try {
      const scriptPath = path.join(tempRoot, "scripts/check-architecture-contract.mjs")
      const packageDirectory = path.join(tempRoot, "packages/demo")
      const browserProfileDirectory = path.join(tempRoot, ".harness/browser/profile")

      fs.mkdirSync(path.dirname(scriptPath), { recursive: true })
      fs.mkdirSync(path.join(packageDirectory, "src"), { recursive: true })
      fs.mkdirSync(browserProfileDirectory, { recursive: true })
      fs.copyFileSync(sourceScriptPath, scriptPath)
      fs.writeFileSync(
        path.join(packageDirectory, "package.json"),
        JSON.stringify({ name: "demo", private: true })
      )
      fs.writeFileSync(path.join(packageDirectory, "src/index.ts"), "export const demo = true\n")
      fs.symlinkSync(
        "__missing_chrome_profile_file__",
        path.join(browserProfileDirectory, "RunningChromeVersion")
      )

      const result = spawnSync(process.execPath, [scriptPath], {
        cwd: tempRoot,
        encoding: "utf8",
      })

      expect(result.status).toBe(0)
      expect(result.stderr).toBe("")
      expect(result.stdout).toContain("Architecture contract check passed.")
    } finally {
      fs.rmSync(tempRoot, { force: true, recursive: true })
    }
  })
})
