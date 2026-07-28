import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

import { assert, describe, it } from "@effect/vitest"

const repoRoot = fileURLToPath(new URL("../../..", import.meta.url))

describe("private harness state contract", () => {
  it("keeps persisted private worktree state ignored", () => {
    const result = spawnSync(
      "git",
      ["check-ignore", "--quiet", "--no-index", ".harness/private/worktree.seed"],
      {
        cwd: repoRoot,
        encoding: "utf8",
      }
    )

    assert.strictEqual(result.status, 0, result.stderr)
  })
})
