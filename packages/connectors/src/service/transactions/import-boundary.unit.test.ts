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

import ts from "typescript"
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

  it.each([
    ["static import", 'import { storage } from "@repo/storage"', "@repo/storage"],
    ["side-effect import", 'import "@repo/storage"', "@repo/storage"],
    ["re-export", 'export { storage } from "@repo/storage"', "@repo/storage"],
    ["star re-export", 'export * from "@repo/storage"', "@repo/storage"],
    ["dynamic import options", 'void import("@repo/storage", {})', "@repo/storage"],
    [
      "import type expression",
      'type Storage = import("@repo/storage").StorageService',
      "@repo/storage",
    ],
  ])("collects the %s module specifier structurally", (_name, source, specifier) => {
    expect(collectImportSpecifiers(source)).toEqual([specifier])
  })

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
  const sourceFile = ts.createSourceFile(
    "transaction-source.ts",
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS
  )
  const addSpecifier = (node: ts.Node | undefined) => {
    if (node && (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))) {
      specifiers.push(node.text)
    }
  }
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      addSpecifier(node.moduleSpecifier)
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      addSpecifier(node.moduleReference.expression)
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      addSpecifier(node.arguments[0])
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      addSpecifier(node.argument.literal)
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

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
      relativePath: normalizeRelativePath(relative(rootDirectory, filePath)),
      source: readFileSync(filePath, "utf8"),
    })
  }

  return sources
}

function normalizeRelativePath(value: string): string {
  return value.replaceAll("\\", "/")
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
