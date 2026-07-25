import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "vitest"

const transactionDirectory = dirname(fileURLToPath(import.meta.url))
const allowedExternalTransactionImports = new Set([
  resolve(transactionDirectory, "../../errors.js"),
  resolve(transactionDirectory, "../../repository/index.js"),
])
const forbiddenDependencyAccessors = [
  "resolveDocumentsServiceEffect",
  "resolveProviderEffect",
  "resolveStorageServiceEffect",
] as const

describe("connectors service transaction import boundary", () => {
  it("keeps provider, Documents, Storage, and materialization work outside transaction runners", () => {
    const { forbiddenAccessorUses, forbiddenImports } =
      collectTransactionBoundaryViolations(transactionDirectory)

    expect(forbiddenImports).toEqual([])
    expect(forbiddenAccessorUses).toEqual([])
  })

  it.each(["../../index.js", "../factory.js", "../dependencies.js"])(
    "rejects the upward package or service import %s",
    (specifier) => {
      expect(
        isForbiddenTransactionImport({
          filePath: join(transactionDirectory, "factory.ts"),
          rootDirectory: transactionDirectory,
          specifier,
        })
      ).toBe(true)
    }
  )

  it("recursively scans nested transaction sources while ignoring test files", () => {
    const temporaryTransactionDirectory = mkdtempSync(
      join(tmpdir(), "connectors-transaction-boundary-")
    )

    try {
      const nestedDirectory = join(temporaryTransactionDirectory, "nested")

      mkdirSync(nestedDirectory)
      writeFileSync(join(temporaryTransactionDirectory, "root.ts"), 'import "./nested/runner.js"\n')
      writeFileSync(join(nestedDirectory, "runner.ts"), 'import "@repo/storage"\n')
      writeFileSync(join(nestedDirectory, "ignored.unit.test.ts"), 'import "@repo/documents"\n')

      const { forbiddenImports } = collectTransactionBoundaryViolations(
        temporaryTransactionDirectory
      )

      expect(forbiddenImports).toEqual(["nested/runner.ts: @repo/storage"])
    } finally {
      rmSync(temporaryTransactionDirectory, {
        force: true,
        recursive: true,
      })
    }
  })
})

function collectImportSpecifiers(source: string): string[] {
  const specifiers: string[] = []
  const importPattern =
    /(?:from\s+["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\)|import\s+["']([^"']+)["'])/g
  let match = importPattern.exec(source)

  while (match) {
    const specifier = match[1] ?? match[2] ?? match[3]

    if (specifier) {
      specifiers.push(specifier)
    }

    match = importPattern.exec(source)
  }

  return specifiers
}

function collectTransactionBoundaryViolations(rootDirectory: string): {
  readonly forbiddenAccessorUses: string[]
  readonly forbiddenImports: string[]
} {
  const transactionSources = collectTransactionSources(rootDirectory)
  const forbiddenImports = transactionSources.flatMap(({ filePath, relativePath, source }) =>
    collectImportSpecifiers(source)
      .filter((specifier) =>
        isForbiddenTransactionImport({
          filePath,
          rootDirectory,
          specifier,
        })
      )
      .map((specifier) => `${relativePath}: ${specifier}`)
  )
  const forbiddenAccessorUses = transactionSources.flatMap(({ relativePath, source }) =>
    forbiddenDependencyAccessors
      .filter((accessor) => source.includes(accessor))
      .map((accessor) => `${relativePath}: ${accessor}`)
  )

  return {
    forbiddenAccessorUses,
    forbiddenImports,
  }
}

function collectTransactionSources(
  rootDirectory: string,
  directory = rootDirectory
): Array<{
  readonly filePath: string
  readonly relativePath: string
  readonly source: string
}> {
  const sources: Array<{
    readonly filePath: string
    readonly relativePath: string
    readonly source: string
  }> = []

  for (const entry of readdirSync(directory).sort()) {
    const filePath = join(directory, entry)
    const stat = statSync(filePath)

    if (stat.isDirectory()) {
      sources.push(...collectTransactionSources(rootDirectory, filePath))
      continue
    }
    if (!entry.endsWith(".ts") || entry.endsWith(".test.ts")) {
      continue
    }

    sources.push({
      filePath,
      relativePath: relative(rootDirectory, filePath),
      source: readFileSync(filePath, "utf8"),
    })
  }

  return sources
}

function isForbiddenTransactionImport(input: {
  readonly filePath: string
  readonly rootDirectory: string
  readonly specifier: string
}): boolean {
  if (input.specifier.startsWith(".")) {
    const importedPath = resolve(dirname(input.filePath), input.specifier)

    if (allowedExternalTransactionImports.has(importedPath)) {
      return false
    }

    const importedRelativePath = relative(input.rootDirectory, importedPath)

    if (
      importedRelativePath === ".." ||
      importedRelativePath.startsWith(`..${sep}`) ||
      isAbsolute(importedRelativePath)
    ) {
      return true
    }
  }

  return (
    input.specifier === "@repo/connectors" ||
    input.specifier.startsWith("@repo/connectors/") ||
    input.specifier === "@repo/documents" ||
    input.specifier.startsWith("@repo/documents/") ||
    input.specifier === "@repo/storage" ||
    input.specifier.startsWith("@repo/storage/") ||
    /(?:^|\/)providers(?:\/|$)/.test(input.specifier) ||
    /(?:^|\/)(?:materialization|provider-workflows)(?:\.js)?$/.test(input.specifier)
  )
}
