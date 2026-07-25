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
const forbiddenDependencyAccessors = new Set(["generationReader", "validateGenerationScopeEffect"])
const forbiddenRuntimePackages = [
  "@repo/ai",
  "@repo/agents",
  "@repo/api",
  "@repo/api-client",
  "@repo/chat",
  "@repo/connectors",
  "@repo/documents",
  "@repo/email",
  "@repo/evals",
  "@repo/evidence",
  "@repo/exports",
  "@repo/payments",
  "@repo/queues",
  "@repo/storage",
  "@repo/tools",
  "@repo/workflows",
  "ai",
  "chat",
  "resend",
  "stripe",
] as const

describe("evidence service transaction import boundary", () => {
  it("keeps AI owner validation and external work outside transaction runners", () => {
    const { forbiddenAccessorUses, forbiddenImports } =
      collectTransactionBoundaryViolations(transactionDirectory)

    expect(forbiddenImports).toEqual([])
    expect(forbiddenAccessorUses).toEqual([])
  })

  it.each(["../../errors.js", "../../repository/index.js"])(
    "allows the transaction-owned seam %s",
    (specifier) => {
      expect(
        isForbiddenTransactionImport({
          filePath: join(transactionDirectory, "factory.ts"),
          rootDirectory: transactionDirectory,
          specifier,
        })
      ).toBe(false)
    }
  )

  it.each(["@repo/audit", "@repo/db/transaction", "effect"])(
    "allows the transaction runtime import %s",
    (specifier) => {
      expect(
        isForbiddenTransactionImport({
          filePath: join(transactionDirectory, "factory.ts"),
          rootDirectory: transactionDirectory,
          specifier,
        })
      ).toBe(false)
    }
  )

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
    "@repo/evidence",
    "@repo/documents/citation-source",
    "@repo/ai",
    "@repo/audit/testing",
    "@repo/storage",
    "@repo/queues",
    "@repo/workflows",
    "@repo/db",
    "@repo/db/client",
    "@repo/db/schema",
    "./providers/mock.js",
  ])("rejects the package or runtime import %s", (specifier) => {
    expect(
      isForbiddenTransactionImport({
        filePath: join(transactionDirectory, "factory.ts"),
        rootDirectory: transactionDirectory,
        specifier,
      })
    ).toBe(true)
  })

  it.each([
    ["static import", 'import { ai } from "@repo/ai"', "@repo/ai"],
    ["side-effect import", 'import "@repo/ai"', "@repo/ai"],
    ["import equals", 'import ai = require("@repo/ai")', "@repo/ai"],
    ["re-export", 'export { ai } from "@repo/ai"', "@repo/ai"],
    ["star re-export", 'export * from "@repo/ai"', "@repo/ai"],
    ["dynamic import options", 'void import("@repo/ai", {})', "@repo/ai"],
    ["import type expression", 'type Ai = import("@repo/ai").AiService', "@repo/ai"],
  ])("collects the %s module specifier structurally", (_name, source, specifier) => {
    expect(collectImportSpecifiers(source)).toEqual([specifier])
  })

  it.each([
    ["identifier property", "void dependencies.generationReader", "generationReader"],
    [
      "identifier binding",
      "const { validateGenerationScopeEffect } = dependencies",
      "validateGenerationScopeEffect",
    ],
    ["string-literal element access", 'void dependencies["generationReader"]', "generationReader"],
    [
      "template-literal element access",
      "void dependencies[`validateGenerationScopeEffect`]",
      "validateGenerationScopeEffect",
    ],
  ])("collects the forbidden accessor from %s structurally", (_name, source, accessor) => {
    expect(collectForbiddenAccessorUses(source)).toEqual([accessor])
  })

  it("recursively scans nested transaction sources while ignoring test files", () => {
    const temporaryTransactionDirectory = mkdtempSync(
      join(tmpdir(), "evidence-transaction-boundary-")
    )

    try {
      const nestedDirectory = join(temporaryTransactionDirectory, "nested")

      mkdirSync(nestedDirectory)
      writeFileSync(join(temporaryTransactionDirectory, "root.ts"), 'import "./nested/runner.js"\n')
      writeFileSync(
        join(nestedDirectory, "runner.ts"),
        'import "@repo/ai"\nvoid dependencies.generationReader\n'
      )
      writeFileSync(
        join(nestedDirectory, "ignored.unit.test.ts"),
        'import "@repo/documents"\nvoid dependencies.validateGenerationScopeEffect\n'
      )

      const violations = collectTransactionBoundaryViolations(temporaryTransactionDirectory)

      expect(violations.forbiddenImports).toEqual(["nested/runner.ts: @repo/ai"])
      expect(violations.forbiddenAccessorUses).toEqual(["nested/runner.ts: generationReader"])
    } finally {
      rmSync(temporaryTransactionDirectory, {
        force: true,
        recursive: true,
      })
    }
  })

  it("normalizes Windows path separators in diagnostics", () => {
    expect(normalizeRelativePath("nested\\runner.ts")).toBe("nested/runner.ts")
  })
})

function createSourceFile(source: string): ts.SourceFile {
  return ts.createSourceFile(
    "transaction-source.ts",
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS
  )
}

function collectImportSpecifiers(source: string): string[] {
  const specifiers: string[] = []
  const sourceFile = createSourceFile(source)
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

function collectForbiddenAccessorUses(source: string): string[] {
  const accessors = new Set<string>()
  const sourceFile = createSourceFile(source)
  const visit = (node: ts.Node): void => {
    if (ts.isIdentifier(node) && forbiddenDependencyAccessors.has(node.text)) {
      accessors.add(node.text)
    } else if (ts.isElementAccessExpression(node)) {
      const argument = node.argumentExpression

      if (
        (ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument)) &&
        forbiddenDependencyAccessors.has(argument.text)
      ) {
        accessors.add(argument.text)
      }
    }

    ts.forEachChild(node, visit)
  }

  visit(sourceFile)

  return [...accessors].sort()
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
    collectForbiddenAccessorUses(source).map((accessor) => `${relativePath}: ${accessor}`)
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
    isForbiddenAuditImport(input.specifier) ||
    isForbiddenDatabaseImport(input.specifier) ||
    isPackageOrSubpath(input.specifier, forbiddenRuntimePackages) ||
    input.specifier.startsWith("@ai-sdk/") ||
    input.specifier.startsWith("@chat-adapter/") ||
    input.specifier.startsWith("@vercel/") ||
    /(?:^|\/)providers?(?:\/|$)/.test(input.specifier) ||
    /(?:^|\/)(?:materialization|parsers?|queues?|workflows?)(?:\/|\.js$|$)/.test(input.specifier)
  )
}

function isForbiddenAuditImport(specifier: string): boolean {
  return specifier.startsWith("@repo/audit/")
}

function isForbiddenDatabaseImport(specifier: string): boolean {
  return (
    specifier === "@repo/db" ||
    (specifier.startsWith("@repo/db/") && specifier !== "@repo/db/transaction")
  )
}

function isPackageOrSubpath(specifier: string, packages: readonly string[]): boolean {
  return packages.some(
    (packageName) => specifier === packageName || specifier.startsWith(`${packageName}/`)
  )
}
