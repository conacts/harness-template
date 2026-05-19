import fs from "node:fs"
import os from "node:os"
import path from "node:path"

import { Result } from "better-result"
import { describe, expect, it } from "vitest"

import { formatHarnessCliError, runHarnessCli } from "./cli-runner.js"
import { CodexExampleConfigMissingError, HarnessUsageError } from "../errors.js"

describe("runHarnessCli", () => {
  it("prints usage for help requests", async () => {
    const stdout = createBufferedWriter()
    const result = await runHarnessCli({
      argv: ["--help"],
      cwd: process.cwd(),
      env: {},
      stdout,
    })

    expect(Result.isError(result)).toBe(false)

    if (Result.isError(result)) {
      throw result.error
    }

    expect(result.value.exitCode).toBe(0)
    expect(stdout.value()).toContain("Usage: pnpm harness <command>")
  })

  it("returns usage errors for invalid commands", async () => {
    const result = await runHarnessCli({
      argv: ["missing"],
      cwd: process.cwd(),
      env: {},
      stdout: createBufferedWriter(),
    })

    expect(Result.isError(result)).toBe(true)

    if (!Result.isError(result)) {
      throw new Error("Expected invalid command to fail.")
    }

    expect(result.error).toBeInstanceOf(HarnessUsageError)
    expect(formatHarnessCliError(result.error)).toContain("Usage: pnpm harness <command>")
  })

  it("returns typed command errors from harness command boundaries", async () => {
    const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "harness-cli-"))
    const result = await runHarnessCli({
      argv: ["codex", "setup"],
      cwd,
      env: {},
      stdout: createBufferedWriter(),
    })

    expect(Result.isError(result)).toBe(true)

    if (!Result.isError(result)) {
      throw new Error("Expected codex setup to fail.")
    }

    expect(result.error).toBeInstanceOf(CodexExampleConfigMissingError)
    expect(formatHarnessCliError(result.error)).toContain("Codex example config is missing:")
  })
})

function createBufferedWriter() {
  let output = ""

  return {
    value: () => output,
    write: (chunk: string) => {
      output += chunk
    },
  }
}
