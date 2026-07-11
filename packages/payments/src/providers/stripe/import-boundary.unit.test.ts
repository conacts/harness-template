import { readdir, readFile } from "node:fs/promises"
import { join, relative } from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "vitest"

const paymentsSrcDir = fileURLToPath(new URL("../../", import.meta.url))
const stripeClientFile = join(paymentsSrcDir, "providers/stripe/client.ts")
const stripeImportBoundaryTestFile = join(
  paymentsSrcDir,
  "providers/stripe/import-boundary.unit.test.ts"
)
const rootIndexFile = join(paymentsSrcDir, "index.ts")

describe("Stripe provider import boundary", () => {
  it("keeps direct Stripe SDK imports inside the Stripe provider client", async () => {
    const sourceFiles = await listSourceFiles(paymentsSrcDir)
    const directStripeImportFiles: string[] = []

    for (const sourceFile of sourceFiles) {
      if (sourceFile === stripeClientFile || sourceFile === stripeImportBoundaryTestFile) {
        continue
      }

      const sourceText = await readFile(sourceFile, "utf8")

      if (hasDirectStripeImport(sourceText)) {
        directStripeImportFiles.push(relative(paymentsSrcDir, sourceFile))
      }
    }

    expect(directStripeImportFiles).toEqual([])
  })

  it("keeps live Stripe provider exports out of the root package barrel", async () => {
    const rootIndexSource = await readFile(rootIndexFile, "utf8")

    expect(rootIndexSource).not.toContain("./providers/stripe")
  })
})

async function listSourceFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, {
    withFileTypes: true,
  })
  const files: string[] = []

  for (const entry of entries) {
    const absolutePath = join(directory, entry.name)

    if (entry.isDirectory()) {
      files.push(...(await listSourceFiles(absolutePath)))
      continue
    }

    if (entry.isFile() && absolutePath.endsWith(".ts")) {
      files.push(absolutePath)
    }
  }

  return files
}

function hasDirectStripeImport(sourceText: string): boolean {
  return /from\s+["']stripe["']/.test(sourceText)
}
