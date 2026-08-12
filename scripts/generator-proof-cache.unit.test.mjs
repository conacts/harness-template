import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const turboBinary = path.join(repositoryRoot, "node_modules", ".bin", "turbo")

void test("generator process proof is a repository-wide cached root task", () => {
  const packageDocument = readJson(path.join(repositoryRoot, "package.json"))
  const turboDocument = readJson(path.join(repositoryRoot, "turbo.json"))
  assert.ok(isUnknownRecord(packageDocument))
  assert.ok(isUnknownRecord(packageDocument.scripts))
  assert.ok(isUnknownRecord(turboDocument))
  assert.ok(isUnknownRecord(turboDocument.tasks))
  const task = turboDocument.tasks["//#generators:process-check"]
  assert.ok(isUnknownRecord(task))

  assert.equal(
    packageDocument.scripts["generators:check"],
    "pnpm --dir packages/harness exec tsc -p ../../turbo/generators/tsconfig.json && pnpm --dir packages/harness exec node --import tsx ../../turbo/generators/check-snapshots.ts && pnpm --dir packages/harness exec node --import tsx src/generator-proof-observation.ts"
  )
  assert.equal(
    packageDocument.scripts["generators:process-check"],
    "pnpm --dir packages/harness exec node --import tsx ../../turbo/generators/check-command-boundary.ts"
  )
  assert.deepEqual(task.env, ["HARNESS_GENERATOR_PROOF_PLATFORM"])
  assert.deepEqual(task.inputs, ["$TURBO_DEFAULT$"])
  assert.deepEqual(task.outputs, [])

  const linuxDryRun = runRootProofDryRun("linux-x64")
  const windowsDryRun = runRootProofDryRun("win32-x64")
  const dryRun = linuxDryRun
  assert.ok(isUnknownRecord(dryRun))
  assert.ok(Array.isArray(dryRun.tasks))
  /** @type {unknown} */
  const dryRunTask = dryRun.tasks[0]
  assert.ok(isUnknownRecord(dryRunTask))
  assert.ok(isUnknownRecord(dryRunTask.inputs))
  assert.ok(isUnknownRecord(dryRunTask.environmentVariables))
  assert.ok(isUnknownRecord(dryRunTask.environmentVariables.specified))
  assert.deepEqual(dryRunTask.environmentVariables.specified.env, [
    "HARNESS_GENERATOR_PROOF_PLATFORM",
  ])
  assert.ok(Array.isArray(dryRunTask.environmentVariables.configured))
  const configuredEnvironment = /** @type {unknown[]} */ (
    dryRunTask.environmentVariables.configured
  )
  const configuredPlatform = configuredEnvironment[0]
  assert.equal(typeof configuredPlatform, "string")
  assert.match(configuredPlatform, /^HARNESS_GENERATOR_PROOF_PLATFORM=/)
  const inputs = Object.keys(dryRunTask.inputs)

  assert.notEqual(taskHash(linuxDryRun), taskHash(windowsDryRun))

  for (const expectedInput of [
    "package.json",
    "pnpm-lock.yaml",
    "tsconfig.json",
    "packages/harness/package.json",
    "scripts/actions/coverage-catalog.ts",
    "docs/harness/product-domain-generator.md",
    "turbo/generators/check-command-boundary.ts",
    "turbo/generators/templates/package/package.json.hbs",
  ]) {
    assert.ok(inputs.includes(expectedInput), `expected task input ${expectedInput}`)
  }

  assert.equal(
    inputs.some((input) => input.includes("node_modules")),
    false
  )
})

/** @param {string} platform */
function runRootProofDryRun(platform) {
  return readJsonOutput(
    execFileSync(
      "pnpm",
      ["--silent", "turbo", "run", "//#generators:process-check", "--dry-run=json", "--ui=stream"],
      {
        cwd: repositoryRoot,
        encoding: "utf8",
        env: { ...process.env, HARNESS_GENERATOR_PROOF_PLATFORM: platform },
      }
    )
  )
}

/** @param {unknown} dryRun */
function taskHash(dryRun) {
  assert.ok(isUnknownRecord(dryRun))
  assert.ok(Array.isArray(dryRun.tasks))
  const tasks = /** @type {unknown[]} */ (dryRun.tasks)
  const task = tasks[0]
  assert.ok(isUnknownRecord(task))
  assert.equal(typeof task.hash, "string")
  return task.hash
}

void test("missing or corrupt local cache evidence executes the proof again", () => {
  const temporaryRoot = mkdtempSync(path.join(os.tmpdir(), "harness-generator-cache-test-"))
  const fixtureRepository = path.join(temporaryRoot, "repository")
  const fixtureRoot = path.join(fixtureRepository, "fixture")
  const cacheDirectory = path.join(fixtureRepository, ".turbo", "cache")
  const executionLog = path.join(temporaryRoot, "executions.txt")

  try {
    mkdirSync(fixtureRepository)
    writeFileSync(
      path.join(fixtureRepository, "package.json"),
      `${JSON.stringify({ private: true, packageManager: "pnpm@10.33.4" })}\n`
    )
    writeFileSync(
      path.join(fixtureRepository, "turbo.json"),
      `${JSON.stringify({ tasks: { proof: { inputs: ["$TURBO_DEFAULT$"], outputs: [] } } })}\n`
    )
    writeFileSync(
      path.join(fixtureRepository, "proof.mjs"),
      [
        'import { appendFileSync } from "node:fs"',
        'import path from "node:path"',
        'appendFileSync(path.join(process.cwd(), "..", "..", "executions.txt"), "executed\\n")',
        'process.stdout.write("{\\"ok\\":true}\\n")',
        "",
      ].join("\n")
    )
    writeFileSync(path.join(fixtureRepository, "pnpm-workspace.yaml"), 'packages:\n  - "fixture"\n')
    writeFileSync(
      path.join(fixtureRepository, "pnpm-lock.yaml"),
      "lockfileVersion: '9.0'\nsettings:\n  autoInstallPeers: true\n  excludeLinksFromLockfile: false\nimporters:\n  .: {}\n  fixture: {}\n"
    )
    writeFileSync(path.join(fixtureRepository, ".gitignore"), ".turbo/\n")
    mkdirSync(fixtureRoot)
    writeFileSync(
      path.join(fixtureRoot, "package.json"),
      `${JSON.stringify({ name: "cache-proof-fixture", private: true, scripts: { proof: "node ../proof.mjs" } })}\n`
    )

    assert.equal(runProof(fixtureRepository, cacheDirectory), "executed")
    assert.equal(readExecutions(executionLog), 1)

    assert.equal(runProof(fixtureRepository, cacheDirectory), "cached")
    assert.equal(readExecutions(executionLog), 1)

    rmSync(cacheDirectory, { force: true, recursive: true })
    assert.equal(runProof(fixtureRepository, cacheDirectory), "executed")
    assert.equal(readExecutions(executionLog), 2)

    const cacheMetadata = readdirSync(cacheDirectory, { recursive: true })
      .map(String)
      .find((entry) => entry.endsWith("-meta.json"))
    if (cacheMetadata === undefined) {
      throw new Error("expected Turbo to persist local cache metadata")
    }
    writeFileSync(path.join(cacheDirectory, cacheMetadata), "corrupt-cache-evidence")

    assert.equal(runProof(fixtureRepository, cacheDirectory), "executed")
    assert.equal(readExecutions(executionLog), 3)
  } finally {
    rmSync(temporaryRoot, { force: true, recursive: true })
  }
})

/**
 * @param {string} cwd
 * @param {string} cacheDirectory
 */
function runProof(cwd, cacheDirectory) {
  const summariesDirectory = path.join(cwd, ".turbo", "runs")
  const summariesBefore = listRunSummaries(summariesDirectory)
  const output = execFileSync(
    turboBinary,
    [
      "run",
      "proof",
      "--filter=cache-proof-fixture",
      `--cache-dir=${cacheDirectory}`,
      "--ui=stream",
      "--summarize",
    ],
    { cwd, encoding: "utf8" }
  )
  assert.match(output, /\{"ok":true\}/)

  const newSummaries = [...listRunSummaries(summariesDirectory)].filter(
    (entry) => !summariesBefore.has(entry)
  )
  assert.equal(newSummaries.length, 1)
  const summary = readJson(path.join(summariesDirectory, newSummaries[0]))
  assert.ok(isUnknownRecord(summary))
  assert.ok(Array.isArray(summary.tasks))
  const tasks = /** @type {unknown[]} */ (summary.tasks)
  assert.equal(tasks.length, 1)
  const task = tasks[0]
  assert.ok(isUnknownRecord(task))
  assert.ok(isUnknownRecord(task.cache))
  assert.ok(task.cache.status === "HIT" || task.cache.status === "MISS")
  return task.cache.status === "HIT" ? "cached" : "executed"
}

/** @param {string} directory */
function listRunSummaries(directory) {
  return new Set(
    existsSync(directory) ? readdirSync(directory).filter((entry) => entry.endsWith(".json")) : []
  )
}

/** @param {string} logPath */
function readExecutions(logPath) {
  return readFileSync(logPath, "utf8").trim().split("\n").filter(Boolean).length
}

/**
 * @param {string} filePath
 * @returns {unknown}
 */
function readJson(filePath) {
  return readJsonOutput(readFileSync(filePath, "utf8"))
}

/**
 * @param {string} output
 * @returns {unknown}
 */
function readJsonOutput(output) {
  return JSON.parse(output)
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
function isUnknownRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
