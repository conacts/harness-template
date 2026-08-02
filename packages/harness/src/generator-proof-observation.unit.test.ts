import { assert, describe, it } from "@effect/vitest"
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs"
import os from "node:os"
import path from "node:path"

import {
  appendGeneratorProofTimingRecord,
  classifyGeneratorProofProcessResult,
  createGeneratorProofEnvironment,
  createGeneratorProofSpawnOptions,
  findGeneratorProofRunSummary,
  parseGeneratorProofRunSummary,
  selectGeneratorProofRecordCommit,
  type GeneratorProofTimingRecord,
} from "./generator-proof-observation.js"

const RECORD = {
  schemaVersion: 1,
  kind: "generator-proof-timing",
  recordedAt: "2026-08-02T00:00:00.000Z",
  commit: "1234567890abcdef1234567890abcdef12345678",
  taskHash: "42b0180e6941408e",
  outcome: "cached",
  durationMs: 53,
} satisfies GeneratorProofTimingRecord

describe("generator proof observation", () => {
  it("identifies the proof cache by operating system and architecture", () => {
    assert.deepStrictEqual(
      createGeneratorProofEnvironment({ PATH: "/fixture/bin" }, "win32", "arm64"),
      {
        PATH: "/fixture/bin",
        HARNESS_GENERATOR_PROOF_PLATFORM: "win32-arm64",
      }
    )
  })

  it("launches the Windows pnpm shim through a shell", () => {
    assert.strictEqual(createGeneratorProofSpawnOptions("C:\\fixture", {}, "win32").shell, true)
    assert.strictEqual(createGeneratorProofSpawnOptions("/fixture", {}, "linux").shell, false)
  })

  it("classifies command spawn failures without treating them as successful proof", () => {
    const spawnError = new Error("spawn pnpm.cmd EINVAL")

    assert.throws(
      () => classifyGeneratorProofProcessResult({ error: spawnError, status: null }),
      spawnError
    )
    assert.strictEqual(classifyGeneratorProofProcessResult({ status: null }), 1)
    assert.strictEqual(classifyGeneratorProofProcessResult({ status: 0 }), 0)
  })

  it("binds the proof record to an unchanged pre-run commit", () => {
    const proofCommit = "1111111111111111111111111111111111111111"
    const changedCommit = "2222222222222222222222222222222222222222"

    assert.strictEqual(selectGeneratorProofRecordCommit(proofCommit, proofCommit), proofCommit)
    assert.throws(
      () => selectGeneratorProofRecordCommit(proofCommit, changedCommit),
      /Repository HEAD changed during the generator proof/
    )
  })

  it("classifies actual Turbo hit and miss summaries", () => {
    assert.deepStrictEqual(parseGeneratorProofRunSummary(summary("HIT")), {
      outcome: "cached",
      taskHash: RECORD.taskHash,
    })
    assert.deepStrictEqual(parseGeneratorProofRunSummary(summary("MISS")), {
      outcome: "executed",
      taskHash: RECORD.taskHash,
    })
  })

  it("rejects an ambiguous task summary", () => {
    assert.throws(() => parseGeneratorProofRunSummary({ tasks: [] }))
    assert.throws(() => parseGeneratorProofRunSummary(summary("BYPASS")))
  })

  it("selects this invocation's summary when an unrelated Turbo run finishes concurrently", () => {
    const repositoryRoot = mkdtempSync(path.join(os.tmpdir(), "harness-generator-summary-"))
    const summariesDirectory = path.join(repositoryRoot, ".turbo", "runs")
    const previousSummary = "previous.json"
    const unrelatedSummary = "unrelated.json"
    const proofSummary = "proof.json"

    try {
      mkdirSync(summariesDirectory, { recursive: true })
      writeSummary(path.join(summariesDirectory, previousSummary), summary("MISS"))
      writeSummary(path.join(summariesDirectory, unrelatedSummary), {
        tasks: [{ task: "lint", hash: "lint-hash", cache: { status: "MISS" } }],
      })
      writeSummary(path.join(summariesDirectory, proofSummary), summary("HIT"))

      assert.strictEqual(
        findGeneratorProofRunSummary(summariesDirectory, new Set([previousSummary])),
        path.join(summariesDirectory, proofSummary)
      )
    } finally {
      rmSync(repositoryRoot, { force: true, recursive: true })
    }
  })

  it("appends a private machine-readable outcome record", () => {
    const repositoryRoot = mkdtempSync(path.join(os.tmpdir(), "harness-generator-proof-log-"))
    const stateDirectory = path.join(repositoryRoot, ".harness")
    const logDirectory = path.join(stateDirectory, "logs")
    const logPath = path.join(logDirectory, "generator-proof-timing.jsonl")

    try {
      appendGeneratorProofTimingRecord(repositoryRoot, RECORD)
      chmodSync(stateDirectory, 0o755)
      chmodSync(logDirectory, 0o755)
      chmodSync(logPath, 0o644)
      appendGeneratorProofTimingRecord(repositoryRoot, { ...RECORD, outcome: "executed" })

      assert.strictEqual(statSync(stateDirectory).mode & 0o777, 0o700)
      assert.strictEqual(statSync(logDirectory).mode & 0o777, 0o700)
      assert.strictEqual(statSync(logPath).mode & 0o777, 0o600)
      assert.deepStrictEqual(
        readFileSync(logPath, "utf8").trim().split("\n").map(parseJsonUnknown),
        [RECORD, { ...RECORD, outcome: "executed" }]
      )
    } finally {
      rmSync(repositoryRoot, { force: true, recursive: true })
    }
  })
})

function parseJsonUnknown(value: string): unknown {
  return JSON.parse(value) as unknown
}

function writeSummary(filePath: string, value: unknown): void {
  writeFileSync(filePath, `${JSON.stringify(value)}\n`, "utf8")
}

function summary(status: string): unknown {
  return {
    tasks: [
      {
        task: "generators:process-check",
        hash: RECORD.taskHash,
        cache: { status },
      },
    ],
  }
}
