import { readFile } from "node:fs/promises"
import { fileURLToPath } from "node:url"

import tailwindcss from "@tailwindcss/postcss"
import postcss from "postcss"
import { describe, expect, it } from "vitest"

const packageStylesheetPath = fileURLToPath(new URL("./globals.css", import.meta.url))

async function compileStylesheet(path: string): Promise<string> {
  const source = await readFile(path, "utf8")
  const result = await postcss([tailwindcss()]).process(source, { from: path })

  return result.css
}

describe("shared UI stylesheet ownership", () => {
  it("generates utilities from package-local component sources", async () => {
    const packageCss = await compileStylesheet(packageStylesheetPath)

    expect(packageCss).toContain("max-height: 22rem")
  })

  it("provides a non-circular sans-serif fallback contract", async () => {
    const packageCss = await compileStylesheet(packageStylesheetPath)

    expect(packageCss).toContain(
      "--font-sans: var(--font-sans-override, ui-sans-serif, system-ui, sans-serif)"
    )
    expect(packageCss).not.toContain("--font-sans: var(--font-sans)")
  })
})
