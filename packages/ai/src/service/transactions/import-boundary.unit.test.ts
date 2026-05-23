import { readFileSync, readdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "vitest"

const transactionDirectory = dirname(fileURLToPath(import.meta.url))

describe("AI service transaction import boundary", () => {
  it("keeps provider, runtime, and external work outside transaction runners", () => {
    const sources = readdirSync(transactionDirectory)
      .filter((fileName) => fileName.endsWith(".ts") && !fileName.endsWith(".test.ts"))
      .map((fileName) => readFileSync(join(transactionDirectory, fileName), "utf8"))
      .join("\n")

    expect(sources).not.toMatch(/@repo\/storage/)
    expect(sources).not.toMatch(/\bfrom\s+["']ai["']/)
    expect(sources).not.toMatch(/providers\//)
    expect(sources).not.toMatch(/vercel-gateway/)
  })
})
