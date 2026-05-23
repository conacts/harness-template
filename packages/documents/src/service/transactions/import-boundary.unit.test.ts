import { readFileSync, readdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "vitest"

const transactionDirectory = dirname(fileURLToPath(import.meta.url))

describe("documents service transaction import boundary", () => {
  it("keeps parser, storage, and AI work outside transaction runners", () => {
    const sources = readdirSync(transactionDirectory)
      .filter((fileName) => fileName.endsWith(".ts") && !fileName.endsWith(".test.ts"))
      .map((fileName) => readFileSync(join(transactionDirectory, fileName), "utf8"))
      .join("\n")

    expect(sources).not.toMatch(/@repo\/storage/)
    expect(sources).not.toMatch(/@repo\/ai/)
    expect(sources).not.toMatch(/parsers\//)
    expect(sources).not.toMatch(/(?:\.\.\/)+storage\.js/)
  })
})
