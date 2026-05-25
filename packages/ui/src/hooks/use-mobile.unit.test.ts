import { readFile } from "node:fs/promises"

import { describe, expect, it } from "vitest"

describe("useIsMobile", () => {
  it("declares a client boundary for direct public hook imports", async () => {
    const source = await readFile(new URL("./use-mobile.ts", import.meta.url), "utf8")

    expect(source.startsWith('"use client"')).toBe(true)
  })
})
