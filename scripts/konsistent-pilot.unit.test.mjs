import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import path from "node:path"
import test from "node:test"

const repositoryRoot = fileURLToPath(new URL("..", import.meta.url))
const configPath = path.join(repositoryRoot, "konsistent.json")
const executablePath = path.join(repositoryRoot, "node_modules", ".bin", "konsistent")
const fixtureRoot = path.join(repositoryRoot, "scripts", "fixtures", "konsistent")

/**
 * @typedef {{
 *   conventionName: string
 *   filePath: string
 *   message: string
 *   predicateName: string
 *   severity: "error" | "warning"
 * }} KonsistentDiagnostic
 */

/** @param {unknown} value @returns {value is KonsistentDiagnostic} */
function isKonsistentDiagnostic(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    "conventionName" in value &&
    typeof value.conventionName === "string" &&
    "filePath" in value &&
    typeof value.filePath === "string" &&
    "message" in value &&
    typeof value.message === "string" &&
    "predicateName" in value &&
    typeof value.predicateName === "string" &&
    "severity" in value &&
    (value.severity === "error" || value.severity === "warning")
  )
}

/** @param {string} fixtureName */
function runFixture(fixtureName) {
  const result = spawnSync(
    executablePath,
    ["check", "--config-path", configPath, "--format=json", "--max-diagnostics=1000"],
    {
      cwd: path.join(fixtureRoot, fixtureName),
      encoding: "utf8",
      env: {
        ...process.env,
        CI: "true",
        KONSISTENT_NO_UPDATE_CHECK: "true",
      },
    }
  )

  assert.equal(result.signal, null, result.stderr)
  const parsed = /** @type {unknown} */ (JSON.parse(result.stdout))
  assert.ok(Array.isArray(parsed), result.stdout)
  assert.ok(parsed.every(isKonsistentDiagnostic), result.stdout)

  return {
    diagnostics: parsed,
    status: result.status,
    stderr: result.stderr,
  }
}

void test("the tracked Konsistent configuration validates", () => {
  const result = spawnSync(executablePath, ["validate", "--config-path", configPath], {
    cwd: repositoryRoot,
    encoding: "utf8",
    env: {
      ...process.env,
      CI: "true",
      KONSISTENT_NO_UPDATE_CHECK: "true",
    },
  })

  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /Configuration is valid\./)
})

void test("the pilot accepts a conforming structural fixture", () => {
  const result = runFixture("passing")

  assert.equal(result.status, 0, result.stderr)
  assert.deepEqual(result.diagnostics, [])
})

void test("the pilot reports deterministic convention identities for structural drift", () => {
  const result = runFixture("failing")

  assert.equal(result.status, 1)
  assert.deepEqual(
    new Set(result.diagnostics.map((diagnostic) => diagnostic.conventionName)),
    new Set([
      "lifecycle-database-runners-use-shared-transaction",
      "lifecycle-transaction-directory-shape",
      "package-action-manifests-use-action-definitions",
      "transaction-runners-belong-to-services",
    ])
  )
  assert.ok(
    result.diagnostics.some(
      (diagnostic) =>
        diagnostic.conventionName === "transaction-runners-belong-to-services" &&
        diagnostic.filePath === "packages/example/src/repository/transactions/nested/legacy.ts"
    )
  )
})
