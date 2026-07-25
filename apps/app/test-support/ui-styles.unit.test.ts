import { readFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"

import tailwindcss from "@tailwindcss/postcss"
import postcss from "postcss"
import { describe, expect, it } from "vitest"

const appStylesheetPath = fileURLToPath(new URL("../app/globals.css", import.meta.url))

describe("application-owned Tailwind sources", () => {
  it("generates package and application utilities through public styles", async () => {
    const source = await readFile(appStylesheetPath, "utf8")
    const result = await postcss([tailwindcss()]).process(source, {
      from: appStylesheetPath,
    })

    expect(result.css).toContain("max-height: 22rem")
    expect(result.css).toContain("grid-template-columns: minmax(0,3fr) minmax(20rem,2fr)")
  })
})
