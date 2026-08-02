import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

void test("repository health reports the latest valid signoff phase breakdown", () => {
  const logDirectory = mkdtempSync(path.join(os.tmpdir(), "harness-repository-health-test-"))

  try {
    const record = {
      schemaVersion: 1,
      kind: "signoff-timing",
      recordedAt: new Date().toISOString(),
      commit: "1234567890abcdef1234567890abcdef12345678",
      status: "success",
      totalMs: 2_000,
      phases: [
        { name: "preflight", status: "success", durationMs: 250 },
        { name: "checks", status: "success", durationMs: 1_750 },
      ],
    }
    writeFileSync(
      path.join(logDirectory, "signoff-timing.jsonl"),
      `${JSON.stringify(record)}\n{"kind":"partial"\n`
    )
    writeFileSync(
      path.join(logDirectory, "generator-proof-timing.jsonl"),
      `${JSON.stringify({
        schemaVersion: 1,
        kind: "generator-proof-timing",
        recordedAt: new Date().toISOString(),
        commit: record.commit,
        taskHash: "42b0180e6941408e",
        outcome: "cached",
        durationMs: 53,
      })}\n`
    )

    const output = execFileSync(
      process.execPath,
      ["scripts/repository-health.mjs", "report", "--logs-directory", logDirectory],
      { cwd: repositoryRoot, encoding: "utf8" }
    )

    assert.match(output, /Signoff: 2\.0s succeeded \(just now, 12345678\)/)
    assert.match(output, /preflight 250ms · checks 1\.8s/)
    assert.match(output, /Generator proof: cache hit in 53ms \(just now, 12345678, task 42b0180e\)/)
  } finally {
    rmSync(logDirectory, { force: true, recursive: true })
  }
})
