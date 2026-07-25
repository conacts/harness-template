import { readdirSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "vitest"

const transactionDirectory = dirname(fileURLToPath(import.meta.url))

describe("connectors service transaction import boundary", () => {
  it("keeps provider, Documents, Storage, and materialization work outside transaction runners", () => {
    const transactionSources = readdirSync(transactionDirectory)
      .filter((fileName) => fileName.endsWith(".ts") && !fileName.endsWith(".test.ts"))
      .map((fileName) => ({
        fileName,
        source: readFileSync(join(transactionDirectory, fileName), "utf8"),
      }))
    const forbiddenImports = transactionSources.flatMap(({ fileName, source }) =>
      collectImportSpecifiers(source)
        .filter(isForbiddenTransactionImport)
        .map((specifier) => `${fileName}: ${specifier}`)
    )
    const forbiddenDependencyAccessors = [
      "resolveDocumentsServiceEffect",
      "resolveProviderEffect",
      "resolveStorageServiceEffect",
    ]
    const forbiddenAccessorUses = transactionSources.flatMap(({ fileName, source }) =>
      forbiddenDependencyAccessors
        .filter((accessor) => source.includes(accessor))
        .map((accessor) => `${fileName}: ${accessor}`)
    )

    expect(forbiddenImports).toEqual([])
    expect(forbiddenAccessorUses).toEqual([])
  })
})

function collectImportSpecifiers(source: string): string[] {
  const specifiers: string[] = []
  const importPattern = /(?:from\s+["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\))/g
  let match = importPattern.exec(source)

  while (match) {
    const specifier = match[1] ?? match[2]

    if (specifier) {
      specifiers.push(specifier)
    }

    match = importPattern.exec(source)
  }

  return specifiers
}

function isForbiddenTransactionImport(specifier: string): boolean {
  return (
    specifier === "@repo/documents" ||
    specifier.startsWith("@repo/documents/") ||
    specifier === "@repo/storage" ||
    specifier.startsWith("@repo/storage/") ||
    /(?:^|\/)providers(?:\/|$)/.test(specifier) ||
    /(?:^|\/)(?:materialization|provider-workflows)(?:\.js)?$/.test(specifier)
  )
}
