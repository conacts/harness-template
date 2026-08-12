import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { resolve } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

const repoRoot = fileURLToPath(new URL("..", import.meta.url))
const reportScript = fileURLToPath(new URL("./report-action-audit-proof.ts", import.meta.url))
const tsxLoader = resolve(repoRoot, "packages/harness/node_modules/tsx/dist/loader.mjs")

void test("source inventory failures stay machine-readable at the operator boundary", () => {
  const result = spawnSync(process.execPath, ["--import", tsxLoader, reportScript], {
    cwd: repoRoot,
    encoding: "utf8",
    env: {
      PATH: "",
    },
  })

  assert.equal(result.status, 1)
  assert.equal(result.stdout, "")
  assert.deepEqual(JSON.parse(result.stderr), {
    actionId: null,
    auditAction: null,
    code: "ActionAuditProofSourceInventoryError",
    filePath: null,
    message: "Failed to read tracked repository source with `git ls-files`.",
  })
})
