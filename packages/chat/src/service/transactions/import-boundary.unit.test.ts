import { readFileSync, readdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "vitest"

const transactionDirectory = dirname(fileURLToPath(import.meta.url))

describe("chat service transaction import boundary", () => {
  it("keeps SDK, AI, agents, tools, and provider work outside transaction runners", () => {
    const sources = readdirSync(transactionDirectory)
      .filter((fileName) => fileName.endsWith(".ts") && !fileName.endsWith(".test.ts"))
      .map((fileName) => readFileSync(join(transactionDirectory, fileName), "utf8"))
      .join("\n")

    expect(sources).not.toMatch(/@repo\/ai/)
    expect(sources).not.toMatch(/@repo\/agents/)
    expect(sources).not.toMatch(/@repo\/tools/)
    expect(sources).not.toMatch(/(?:\.\.\/)+sdk\//)
    expect(sources).not.toMatch(/from\s+["']ai["']/)
    expect(sources).not.toMatch(/from\s+["']chat["']/)
    expect(sources).not.toMatch(/from\s+["']chat\/ai["']/)
  })
})
