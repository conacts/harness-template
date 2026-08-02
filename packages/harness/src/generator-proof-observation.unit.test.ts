import { assert, describe, it } from "@effect/vitest"
import { chmodSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs"
import os from "node:os"
import path from "node:path"

import {
  appendGeneratorProofTimingRecord,
  createGeneratorProofEnvironment,
  parseGeneratorProofRunSummary,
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
