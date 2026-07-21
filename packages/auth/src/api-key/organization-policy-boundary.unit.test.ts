import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

describe("organization API key policy boundary", () => {
  it("stays self-contained for browser consumers", () => {
    const source = readFileSync(new URL("./organization-policy.ts", import.meta.url), "utf8")

    expect(source).not.toMatch(/^import\s/m)
    expect(source).not.toContain("better-auth")
    expect(source).not.toContain("@repo/")
  })
})
